import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { segmentRulesToWhere } from "@/lib/audience/segments";
import type { SegmentRules } from "@/lib/validations/audience";
import { writeAuditLog } from "@/server/audit";

export async function listSegments(
  organizationId: string,
  options?: { withCounts?: boolean },
) {
  const segments = await prisma.segment.findMany({
    where: { organizationId },
    orderBy: { name: "asc" },
  });

  // Counts are expensive (one query per segment). Skip by default for fast lists/dropdowns.
  if (!options?.withCounts) {
    return segments.map((segment) => ({ ...segment, matchedCount: 0 }));
  }

  const withCounts = await Promise.all(
    segments.map(async (segment) => {
      const where = segmentRulesToWhere(organizationId, segment.rules as SegmentRules);
      const count = await prisma.contact.count({ where });
      return { ...segment, matchedCount: count };
    }),
  );

  return withCounts;
}

export async function getSegment(organizationId: string, segmentId: string) {
  const segment = await prisma.segment.findFirst({
    where: { id: segmentId, organizationId },
  });
  if (!segment) throw new NotFoundError("Segment not found");

  const where = segmentRulesToWhere(organizationId, segment.rules as SegmentRules);
  const [matchedCount, contacts] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      take: 50,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        status: true,
        company: true,
      },
    }),
  ]);

  return { ...segment, matchedCount, contacts };
}

export async function createSegment(params: {
  organizationId: string;
  userId: string;
  name: string;
  description?: string | null;
  rules: SegmentRules;
}) {
  // Validate rules compile
  segmentRulesToWhere(params.organizationId, params.rules);

  try {
    const segment = await prisma.segment.create({
      data: {
        organizationId: params.organizationId,
        name: params.name,
        description: params.description || null,
        rules: params.rules as Prisma.InputJsonValue,
      },
    });

    await writeAuditLog({
      action: "segment.created",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "segment",
      resourceId: segment.id,
      metadata: { name: segment.name },
    });

    return segment;
  } catch {
    throw new ValidationError("A segment with this name already exists");
  }
}

export async function updateSegment(params: {
  organizationId: string;
  userId: string;
  segmentId: string;
  name: string;
  description?: string | null;
  rules: SegmentRules;
}) {
  const existing = await prisma.segment.findFirst({
    where: { id: params.segmentId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("Segment not found");

  segmentRulesToWhere(params.organizationId, params.rules);

  try {
    const segment = await prisma.segment.update({
      where: { id: params.segmentId },
      data: {
        name: params.name,
        description: params.description === undefined ? undefined : params.description || null,
        rules: params.rules as Prisma.InputJsonValue,
      },
    });

    await writeAuditLog({
      action: "segment.updated",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "segment",
      resourceId: segment.id,
    });

    return segment;
  } catch {
    throw new ValidationError("A segment with this name already exists");
  }
}

export async function deleteSegment(params: {
  organizationId: string;
  userId: string;
  segmentId: string;
}) {
  const existing = await prisma.segment.findFirst({
    where: { id: params.segmentId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("Segment not found");

  await prisma.segment.delete({ where: { id: params.segmentId } });

  await writeAuditLog({
    action: "segment.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "segment",
    resourceId: params.segmentId,
    metadata: { name: existing.name },
  });
}

export async function previewSegment(organizationId: string, rules: SegmentRules) {
  const where = segmentRulesToWhere(organizationId, rules);
  const [count, sample] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      take: 10,
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, firstName: true, lastName: true, status: true },
    }),
  ]);
  return { count, sample };
}
