import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  hasWorkspacePermission,
  listWorkspacePermissions,
  normalizeWorkspaceRole,
} from "../src/lib/auth/workspace-rbac";
import {
  getTeamOverview,
  removeTeamMember,
  updateTeamMemberRole,
} from "../src/server/services/team";
import { listWorkspaceAuditLogs, exportWorkspaceAuditLogsCsv } from "../src/server/services/workspace-audit";
import { writeAuditLog } from "../src/server/audit";
import { ForbiddenError, ValidationError } from "../src/lib/errors";
import { assertWithinTeamMemberLimit } from "../src/server/services/entitlements";

const prisma = new PrismaClient();

describe("workspace RBAC matrix", () => {
  it("grants send/settings/team manage to owners and admins only", () => {
    expect(hasWorkspacePermission("owner", "campaigns:send")).toBe(true);
    expect(hasWorkspacePermission("admin", "campaigns:send")).toBe(true);
    expect(hasWorkspacePermission("member", "campaigns:send")).toBe(false);
    expect(hasWorkspacePermission("member", "settings:write")).toBe(false);
    expect(hasWorkspacePermission("member", "team:manage")).toBe(false);
    expect(hasWorkspacePermission("member", "audit:read")).toBe(false);
    expect(hasWorkspacePermission("member", "campaigns:write")).toBe(true);
    expect(hasWorkspacePermission("member", "contacts:write")).toBe(true);
    expect(normalizeWorkspaceRole("unknown")).toBe("member");
    expect(listWorkspacePermissions("admin")).toContain("automations:manage");
  });
});

describe("team + workspace audit services", () => {
  let organizationId = "";
  let ownerMemberId = "";
  let ownerUserId = "";
  let memberUserId = "";

  beforeAll(async () => {
    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const owner = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    const member = await prisma.user.findUnique({ where: { email: "member@mailflow.dev" } });
    if (!org || !owner || !member) throw new Error("Seed data missing — run npm run db:seed");

    organizationId = org.id;
    ownerUserId = owner.id;
    memberUserId = member.id;

    const ownerMembership = await prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId: ownerUserId } },
    });
    let memberMembership = await prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId: memberUserId } },
    });

    if (!memberMembership) {
      memberMembership = await prisma.member.create({
        data: {
          organizationId,
          userId: memberUserId,
          role: "member",
        },
      });
    } else if (memberMembership.role !== "member") {
      memberMembership = await prisma.member.update({
        where: { id: memberMembership.id },
        data: { role: "member" },
      });
    }

    if (!ownerMembership) throw new Error("Owner membership missing");
    ownerMemberId = ownerMembership.id;
    expect(memberMembership.id).toBeTruthy();

    await writeAuditLog({
      action: "test.workspace_audit",
      organizationId,
      userId: ownerUserId,
      resourceType: "test",
      resourceId: "workspace-rbac",
      metadata: { ok: true },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { organizationId, action: "test.workspace_audit" },
    });
    await prisma.$disconnect();
  });

  it("lists team members and seat usage for a workspace", async () => {
    const overview = await getTeamOverview(organizationId);
    expect(overview.members.some((row) => row.user.email === "demo@mailflow.dev")).toBe(true);
    expect(overview.usage.teamMembers).toBeGreaterThanOrEqual(1);
    expect(overview.usage.teamMemberLimit).toBeGreaterThan(0);
  });

  it("prevents demoting the last owner", async () => {
    const owners = await prisma.member.findMany({
      where: { organizationId, role: "owner" },
    });
    // Ensure only one owner for this assertion path when possible.
    for (const row of owners) {
      if (row.id !== ownerMemberId) {
        await prisma.member.update({ where: { id: row.id }, data: { role: "admin" } });
      }
    }

    await expect(
      updateTeamMemberRole({
        organizationId,
        actorUserId: ownerUserId,
        actorRole: "owner",
        memberId: ownerMemberId,
        role: "admin",
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // restore any demoted owners from this test prep
    for (const row of owners) {
      if (row.id !== ownerMemberId) {
        await prisma.member.update({ where: { id: row.id }, data: { role: "owner" } });
      }
    }
  });

  it("prevents members from removing teammates via service actor-role checks", async () => {
    await expect(
      removeTeamMember({
        organizationId,
        actorUserId: memberUserId,
        actorRole: "member",
        memberId: ownerMemberId,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lists and exports workspace-scoped audit logs", async () => {
    const listed = await listWorkspaceAuditLogs({
      organizationId,
      q: "test.workspace_audit",
      page: 1,
      pageSize: 10,
    });
    expect(listed.total).toBeGreaterThanOrEqual(1);
    expect(listed.rows[0]?.action).toBe("test.workspace_audit");

    const otherOrg = await prisma.organization.findFirst({
      where: { id: { not: organizationId } },
    });
    if (otherOrg) {
      const isolated = await listWorkspaceAuditLogs({
        organizationId: otherOrg.id,
        q: "test.workspace_audit",
      });
      expect(isolated.rows.every((row) => row.action !== "test.workspace_audit")).toBe(true);
    }

    const csv = await exportWorkspaceAuditLogsCsv({
      organizationId,
      q: "test.workspace_audit",
    });
    expect(csv).toContain("test.workspace_audit");
    expect(csv.split("\n")[0]).toContain("createdAt");
  });

  it("enforces team member plan limits", async () => {
    const billing = await prisma.billingAccount.findUnique({ where: { organizationId } });
    if (!billing) throw new Error("Billing missing");
    const previousLimit = billing.teamMemberLimit;
    const memberCount = await prisma.member.count({ where: { organizationId } });

    await prisma.billingAccount.update({
      where: { organizationId },
      data: { teamMemberLimit: memberCount },
    });

    await expect(assertWithinTeamMemberLimit(organizationId)).rejects.toThrow(/Team member limit/i);

    await prisma.billingAccount.update({
      where: { organizationId },
      data: { teamMemberLimit: previousLimit },
    });
  });
});
