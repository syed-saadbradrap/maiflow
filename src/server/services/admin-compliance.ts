import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";

export async function getComplianceOverview() {
  const [
    suppressedContacts,
    unsubscribedContacts,
    bounceEvents,
    complaintEvents,
    openAbuseReports,
    consentEvents,
  ] = await Promise.all([
    prisma.contact.count({ where: { suppressed: true } }),
    prisma.contact.count({ where: { status: "unsubscribed" } }),
    prisma.emailTrackingEvent.count({
      where: { type: { in: ["hard_bounce", "soft_bounce"] } },
    }),
    prisma.emailTrackingEvent.count({ where: { type: "complaint" } }),
    prisma.abuseReport.count({ where: { status: "open" } }),
    prisma.consentEvent.count(),
  ]);

  return {
    suppressedContacts,
    unsubscribedContacts,
    bounceEvents,
    complaintEvents,
    openAbuseReports,
    consentEvents,
  };
}

export async function listSuppressionRecords(params?: {
  q?: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const where = {
    OR: [{ suppressed: true }, { status: "suppressed" as const }, { status: "complained" as const }],
    ...(params?.q?.trim()
      ? { email: { contains: params.q.trim(), mode: "insensitive" as const } }
      : {}),
  };

  const [total, items] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        email: true,
        status: true,
        suppressed: true,
        bouncedAt: true,
        unsubscribedAt: true,
        updatedAt: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);

  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function listUnsubscribeRecords(params?: { page?: number; pageSize?: number }) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const where = { status: "unsubscribed" as const };
  const [total, items] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      orderBy: { unsubscribedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        email: true,
        unsubscribedAt: true,
        consentStatus: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function listBounceRecords(params?: { page?: number; pageSize?: number }) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const where = { type: { in: ["hard_bounce" as const, "soft_bounce" as const] } };
  const [total, items] = await Promise.all([
    prisma.emailTrackingEvent.count({ where }),
    prisma.emailTrackingEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        type: true,
        createdAt: true,
        campaignId: true,
        contactId: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function listComplaintRecords(params?: { page?: number; pageSize?: number }) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const where = { type: "complaint" as const };
  const [total, items] = await Promise.all([
    prisma.emailTrackingEvent.count({ where }),
    prisma.emailTrackingEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        type: true,
        createdAt: true,
        campaignId: true,
        contactId: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function listConsentHistory(params?: { page?: number; pageSize?: number }) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const [total, items] = await Promise.all([
    prisma.consentEvent.count(),
    prisma.consentEvent.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        organization: { select: { id: true, name: true, slug: true } },
        contact: { select: { id: true, email: true } },
      },
    }),
  ]);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function listAbuseReports(params?: { page?: number; pageSize?: number; status?: string }) {
  const page = Math.max(1, params?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
  const where = params?.status ? { status: params.status } : {};
  const [total, items] = await Promise.all([
    prisma.abuseReport.count({ where }),
    prisma.abuseReport.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        organization: { select: { id: true, name: true, slug: true } },
      },
    }),
  ]);
  return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function createAbuseReport(params: {
  actorId: string;
  subject: string;
  details?: string;
  organizationId?: string;
  contactId?: string;
  reporterEmail?: string;
}) {
  if (!params.subject.trim()) throw new ValidationError("Subject is required");
  const report = await prisma.abuseReport.create({
    data: {
      subject: params.subject.trim(),
      details: params.details?.trim() || null,
      organizationId: params.organizationId || null,
      contactId: params.contactId || null,
      reporterEmail: params.reporterEmail || null,
      createdById: params.actorId,
      status: "open",
    },
  });
  await writeAuditLog({
    action: "platform.abuse_report.created",
    userId: params.actorId,
    organizationId: params.organizationId,
    resourceType: "abuse_report",
    resourceId: report.id,
  });
  return report;
}

export async function resolveAbuseReport(params: {
  actorId: string;
  reportId: string;
  resolution: string;
  status?: "resolved" | "dismissed";
}) {
  const existing = await prisma.abuseReport.findUnique({ where: { id: params.reportId } });
  if (!existing) throw new NotFoundError("Abuse report not found");
  const updated = await prisma.abuseReport.update({
    where: { id: existing.id },
    data: {
      status: params.status ?? "resolved",
      resolution: params.resolution.trim(),
      resolvedAt: new Date(),
    },
  });
  await writeAuditLog({
    action: "platform.abuse_report.resolved",
    userId: params.actorId,
    organizationId: existing.organizationId,
    resourceType: "abuse_report",
    resourceId: existing.id,
    metadata: { status: updated.status },
  });
  return updated;
}
