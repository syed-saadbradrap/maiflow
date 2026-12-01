import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { ValidationError } from "@/lib/errors";
import { segmentRulesToWhere } from "@/lib/audience/segments";
import type { AudienceConfig } from "@/lib/validations/campaigns";
import type { SegmentRules } from "@/lib/validations/audience";

export type AudienceEstimate = {
  totalCandidates: number;
  eligibleCount: number;
  excluded: {
    unsubscribed: number;
    suppressed: number;
    bounced: number;
    complained: number;
    invalidEmail: number;
    missingConsent: number;
    duplicates: number;
    excludeLists: number;
  };
  sample: Array<{ id: string; email: string; firstName: string | null; lastName: string | null }>;
};

function baseEligibleWhere(organizationId: string): Prisma.ContactWhereInput {
  return {
    organizationId,
    suppressed: false,
    status: { notIn: ["unsubscribed", "bounced", "cleaned", "complained", "suppressed"] },
    consentStatus: { in: ["opted_in", "pending", "unknown"] },
    email: { contains: "@" },
  };
}

export async function buildAudienceWhere(
  organizationId: string,
  config: AudienceConfig,
): Promise<Prisma.ContactWhereInput> {
  const clauses: Prisma.ContactWhereInput[] = [baseEligibleWhere(organizationId)];

  const includeClauses: Prisma.ContactWhereInput[] = [];

  if (config.includeAllSubscribed) {
    includeClauses.push({ status: "subscribed" });
  }

  if (config.listIds.length) {
    const lists = await prisma.contactList.count({
      where: { organizationId, id: { in: config.listIds } },
    });
    if (lists !== config.listIds.length) {
      throw new ValidationError("One or more lists were not found in this workspace");
    }
    includeClauses.push({
      listMemberships: { some: { listId: { in: config.listIds } } },
    });
  }

  if (config.tagIds.length) {
    const tags = await prisma.tag.count({
      where: { organizationId, id: { in: config.tagIds } },
    });
    if (tags !== config.tagIds.length) {
      throw new ValidationError("One or more tags were not found in this workspace");
    }
    includeClauses.push({
      tagAssignments: { some: { tagId: { in: config.tagIds } } },
    });
  }

  if (config.segmentIds.length) {
    const segments = await prisma.segment.findMany({
      where: { organizationId, id: { in: config.segmentIds } },
    });
    if (segments.length !== config.segmentIds.length) {
      throw new ValidationError("One or more segments were not found in this workspace");
    }
    for (const segment of segments) {
      includeClauses.push(segmentRulesToWhere(organizationId, segment.rules as SegmentRules));
    }
  }

  if (includeClauses.length === 0) {
    throw new ValidationError("Select at least one list, segment, tag, or include all subscribers");
  }

  clauses.push({ OR: includeClauses });

  if (config.excludeListIds.length) {
    clauses.push({
      listMemberships: { none: { listId: { in: config.excludeListIds } } },
    });
  }

  return { AND: clauses };
}

export async function estimateCampaignAudience(
  organizationId: string,
  config: AudienceConfig,
): Promise<AudienceEstimate> {
  const where = await buildAudienceWhere(organizationId, config);

  const [eligibleCount, sample, unsubscribed, suppressed, bounced, complained, excludeLists] =
    await Promise.all([
      prisma.contact.count({ where }),
      prisma.contact.findMany({
        where,
        take: 10,
        orderBy: { createdAt: "desc" },
        select: { id: true, email: true, firstName: true, lastName: true },
      }),
      prisma.contact.count({
        where: { organizationId, status: "unsubscribed" },
      }),
      prisma.contact.count({
        where: { organizationId, suppressed: true },
      }),
      prisma.contact.count({
        where: { organizationId, status: "bounced" },
      }),
      prisma.contact.count({
        where: { organizationId, status: "complained" },
      }),
      config.excludeListIds.length
        ? prisma.contactListMember.count({
            where: {
              listId: { in: config.excludeListIds },
              contact: { organizationId },
            },
          })
        : Promise.resolve(0),
    ]);

  return {
    totalCandidates: eligibleCount,
    eligibleCount,
    excluded: {
      unsubscribed,
      suppressed,
      bounced,
      complained,
      invalidEmail: 0,
      missingConsent: 0,
      duplicates: 0,
      excludeLists,
    },
    sample,
  };
}

export async function* iterateAudienceContacts(
  organizationId: string,
  config: AudienceConfig,
  pageSize = 500,
) {
  const where = await buildAudienceWhere(organizationId, config);
  let cursor: string | undefined;

  for (;;) {
    const batch = await prisma.contact.findMany({
      where,
      take: pageSize,
      ...(cursor
        ? {
            skip: 1,
            cursor: { id: cursor },
          }
        : {}),
      orderBy: { id: "asc" },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        company: true,
        status: true,
        suppressed: true,
        consentStatus: true,
      },
    });

    if (batch.length === 0) break;
    yield batch;
    cursor = batch[batch.length - 1]?.id;
    if (batch.length < pageSize) break;
  }
}
