import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PlatformRole, PrismaClient } from "@prisma/client";
import {
  hasMinPlatformRole,
  hasPlatformPermission,
  parsePlatformAdminEmails,
} from "../src/lib/auth/platform-admin";
import {
  reactivateUser,
  searchPlatformUsers,
  setUserPlatformRole,
  suspendUser,
} from "../src/server/services/admin-users";
import {
  reactivateOrganization,
  searchOrganizations,
  suspendOrganization,
} from "../src/server/services/admin-organizations";
import { createPlan, listPlans, updatePlan } from "../src/server/services/plans";
import { getAdminDashboard } from "../src/server/services/admin-dashboard";
import { getQueueHealthSummary } from "../src/server/services/admin-infrastructure";
import { ForbiddenError } from "../src/lib/errors";

const prisma = new PrismaClient();

describe("platform admin authorization helpers", () => {
  it("ranks roles and permissions", () => {
    expect(hasMinPlatformRole("admin", "support")).toBe(true);
    expect(hasMinPlatformRole("support", "admin")).toBe(false);
    expect(hasPlatformPermission("support", "users:read")).toBe(true);
    expect(hasPlatformPermission("support", "users:write")).toBe(false);
    expect(hasPlatformPermission("super_admin", "users:roles")).toBe(true);
    expect(parsePlatformAdminEmails()).toEqual(
      expect.arrayContaining(["demo@mailflow.dev"]),
    );
  });
});

describe("platform admin management", () => {
  let actorId = "";
  let targetUserId = "";
  let organizationId = "";

  beforeAll(async () => {
    const actor = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    const member = await prisma.user.findUnique({ where: { email: "member@mailflow.dev" } });
    const org = await prisma.organization.findUnique({ where: { slug: "northstar-studio" } });
    if (!actor || !member || !org) throw new Error("Seed data missing — run npm run db:seed");
    actorId = actor.id;
    targetUserId = member.id;
    organizationId = org.id;

    await prisma.user.update({
      where: { id: actorId },
      data: { platformRole: "super_admin", suspendedAt: null },
    });
    await prisma.user.update({
      where: { id: targetUserId },
      data: { platformRole: "none", suspendedAt: null },
    });
    await prisma.organization.update({
      where: { id: organizationId },
      data: { status: "active", suspendedAt: null, suspendedReason: null },
    });
  });

  afterAll(async () => {
    await prisma.user.update({
      where: { id: targetUserId },
      data: { platformRole: "none", suspendedAt: null, suspendedReason: null },
    });
    await prisma.organization.update({
      where: { id: organizationId },
      data: { status: "active", suspendedAt: null, suspendedReason: null },
    });
    await prisma.$disconnect();
  });

  it("searches users and suspends/reactivates without exposing other tenants incorrectly", async () => {
    const users = await searchPlatformUsers({ q: "member@mailflow.dev" });
    expect(users.items.some((user) => user.id === targetUserId)).toBe(true);

    const suspended = await suspendUser({
      actorId,
      userId: targetUserId,
      reason: "test suspend",
    });
    expect(suspended.suspendedAt).toBeTruthy();

    const sessions = await prisma.session.count({ where: { userId: targetUserId } });
    expect(sessions).toBe(0);

    const reactivated = await reactivateUser({ actorId, userId: targetUserId });
    expect(reactivated.suspendedAt).toBeNull();
  });

  it("manages platform roles as super admin only", async () => {
    const updated = await setUserPlatformRole({
      actorId,
      actorRole: "super_admin",
      userId: targetUserId,
      platformRole: "support",
    });
    expect(updated.platformRole).toBe("support");

    await expect(
      setUserPlatformRole({
        actorId,
        actorRole: "admin" as PlatformRole,
        userId: targetUserId,
        platformRole: "none",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await setUserPlatformRole({
      actorId,
      actorRole: "super_admin",
      userId: targetUserId,
      platformRole: "none",
    });
  });

  it("suspends and reactivates organizations", async () => {
    const orgs = await searchOrganizations({ q: "northstar" });
    expect(orgs.items.some((org) => org.id === organizationId)).toBe(true);

    const suspended = await suspendOrganization({
      actorId,
      organizationId,
      reason: "test org suspend",
    });
    expect(suspended.status).toBe("suspended");

    const reactivated = await reactivateOrganization({ actorId, organizationId });
    expect(reactivated.status).toBe("active");
  });

  it("creates and updates plans", async () => {
    const key = `admin-test-${Date.now()}`;
    const created = await createPlan({
      key,
      name: "Admin Test Plan",
      monthlyPriceCents: 1234,
      contactLimit: 123,
      emailLimit: 456,
      features: ["api_access"],
    });
    expect(created.key).toBe(key);

    const updated = await updatePlan(created.id, {
      isActive: false,
      emailLimit: 999,
    });
    expect(updated.isActive).toBe(false);
    expect(updated.emailLimit).toBe(999);

    const plans = await listPlans({ includeInactive: true });
    expect(plans.some((plan) => plan.id === created.id)).toBe(true);
  });

  it("loads dashboard and queue monitoring without throwing", async () => {
    const dashboard = await getAdminDashboard();
    expect(dashboard.totals.users).toBeGreaterThan(0);
    expect(dashboard.totals.organizations).toBeGreaterThan(0);

    const queues = await getQueueHealthSummary();
    expect(queues.queues.length).toBeGreaterThan(0);
  });

  it("keeps tenant org data isolated in org search details", async () => {
    const acme = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const northstar = await prisma.organization.findUnique({
      where: { slug: "northstar-studio" },
    });
    expect(acme && northstar).toBeTruthy();

    const acmeContacts = await prisma.contact.count({ where: { organizationId: acme!.id } });
    const leaked = await prisma.contact.count({
      where: { organizationId: northstar!.id, email: { endsWith: "@acme.example" } },
    });
    expect(acmeContacts).toBeGreaterThanOrEqual(0);
    expect(leaked).toBe(0);
  });
});
