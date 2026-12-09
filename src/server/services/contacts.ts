import type { ConsentStatus, ContactStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { segmentRulesToWhere } from "@/lib/audience/segments";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { SegmentRules } from "@/lib/validations/audience";
import { writeAuditLog } from "@/server/audit";
import { normalizeEmail } from "@/lib/audience/email";
import type { ContactInput, ContactListQuery, ContactUpdateInput } from "@/lib/validations/audience";

const contactInclude = {
  tagAssignments: { include: { tag: true } },
  listMemberships: { include: { list: true } },
} satisfies Prisma.ContactInclude;

function parseOptionalDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError("Invalid date value");
  }
  return date;
}

async function assertTagsBelongToOrg(organizationId: string, tagIds: string[]) {
  if (tagIds.length === 0) return;
  const count = await prisma.tag.count({
    where: { organizationId, id: { in: tagIds } },
  });
  if (count !== tagIds.length) {
    throw new ValidationError("One or more tags were not found in this workspace");
  }
}

async function assertListsBelongToOrg(organizationId: string, listIds: string[]) {
  if (listIds.length === 0) return;
  const count = await prisma.contactList.count({
    where: { organizationId, id: { in: listIds } },
  });
  if (count !== listIds.length) {
    throw new ValidationError("One or more lists were not found in this workspace");
  }
}

export async function listContacts(organizationId: string, query: ContactListQuery) {
  let where: Prisma.ContactWhereInput = {
    organizationId,
  };

  if (query.q) {
    where.OR = [
      { email: { contains: query.q, mode: "insensitive" } },
      { firstName: { contains: query.q, mode: "insensitive" } },
      { lastName: { contains: query.q, mode: "insensitive" } },
      { company: { contains: query.q, mode: "insensitive" } },
      { phone: { contains: query.q, mode: "insensitive" } },
    ];
  }
  if (query.status) where.status = query.status;
  if (query.consentStatus) where.consentStatus = query.consentStatus;
  if (query.suppressed) where.suppressed = query.suppressed === "true";
  if (query.tagId) where.tagAssignments = { some: { tagId: query.tagId } };
  if (query.listId) where.listMemberships = { some: { listId: query.listId } };

  if (query.segmentId) {
    const segment = await prisma.segment.findFirst({
      where: { id: query.segmentId, organizationId },
    });
    if (!segment) throw new NotFoundError("Segment not found");
    const segmentWhere = segmentRulesToWhere(organizationId, segment.rules as SegmentRules);
    where = { AND: [where, segmentWhere] };
  }

  const skip = (query.page - 1) * query.pageSize;
  const [total, items] = await Promise.all([
    prisma.contact.count({ where }),
    prisma.contact.findMany({
      where,
      include: contactInclude,
      orderBy: { [query.sort]: query.order },
      skip,
      take: query.pageSize,
    }),
  ]);

  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
  };
}

export async function getContact(organizationId: string, contactId: string) {
  const contact = await prisma.contact.findFirst({
    where: { id: contactId, organizationId },
    include: {
      ...contactInclude,
      notes: { orderBy: { createdAt: "desc" }, take: 50 },
      events: { orderBy: { createdAt: "desc" }, take: 100 },
      consentEvents: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!contact) throw new NotFoundError("Contact not found");
  return contact;
}

export async function createContact(params: {
  organizationId: string;
  userId: string;
  input: ContactInput;
}) {
  const { assertWithinContactLimit } = await import("@/server/services/entitlements");
  await assertWithinContactLimit(params.organizationId);

  const email = normalizeEmail(params.input.email);
  const existing = await prisma.contact.findUnique({
    where: {
      organizationId_email: {
        organizationId: params.organizationId,
        email,
      },
    },
  });
  if (existing) {
    throw new ValidationError("A contact with this email already exists");
  }

  const tagIds = params.input.tagIds ?? [];
  const listIds = params.input.listIds ?? [];
  await assertTagsBelongToOrg(params.organizationId, tagIds);
  await assertListsBelongToOrg(params.organizationId, listIds);

  const consentStatus = (params.input.consentStatus ?? "unknown") as ConsentStatus;
  const status = (params.input.status ?? "subscribed") as ContactStatus;
  const consentAt = parseOptionalDate(params.input.consentAt);
  const birthday = parseOptionalDate(params.input.birthday);

  const contact = await prisma.$transaction(async (tx) => {
    const created = await tx.contact.create({
      data: {
        organizationId: params.organizationId,
        email,
        firstName: params.input.firstName || null,
        lastName: params.input.lastName || null,
        phone: params.input.phone || null,
        company: params.input.company || null,
        address: params.input.address || null,
        birthday,
        source: params.input.source || "manual",
        status,
        consentStatus,
        consentSource: params.input.consentSource || "manual",
        consentAt: consentAt ?? (consentStatus === "opted_in" ? new Date() : null),
        customFields: params.input.customFields ?? undefined,
        subscribedAt: status === "subscribed" ? new Date() : null,
        suppressed: status === "suppressed",
        lastActivityAt: new Date(),
        tagAssignments: tagIds.length
          ? { create: tagIds.map((tagId) => ({ tagId })) }
          : undefined,
        listMemberships: listIds.length
          ? { create: listIds.map((listId) => ({ listId })) }
          : undefined,
      },
      include: contactInclude,
    });

    await tx.consentEvent.create({
      data: {
        organizationId: params.organizationId,
        contactId: created.id,
        status: consentStatus,
        source: params.input.consentSource || "manual",
      },
    });

    await tx.contactEvent.create({
      data: {
        organizationId: params.organizationId,
        contactId: created.id,
        type: "created",
        title: "Contact created",
        description: "Contact added manually",
      },
    });

    if (params.input.note?.trim()) {
      await tx.contactNote.create({
        data: {
          organizationId: params.organizationId,
          contactId: created.id,
          authorId: params.userId,
          body: params.input.note.trim(),
        },
      });
    }

    await tx.activity.create({
      data: {
        organizationId: params.organizationId,
        type: "contact.created",
        title: "Contact added",
        description: created.email,
        metadata: { contactId: created.id },
      },
    });

    return created;
  });

  await writeAuditLog({
    action: "contact.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    resourceId: contact.id,
    metadata: { email: contact.email },
  });

  const { dispatchOutboundWebhookEvent } = await import("@/server/services/outbound-webhooks");
  void dispatchOutboundWebhookEvent({
    organizationId: params.organizationId,
    eventType: "contact.created",
    data: {
      id: contact.id,
      email: contact.email,
      status: contact.status,
      source: contact.source,
    },
  });

  if (contact.status === "subscribed") {
    const { dispatchAutomationTrigger } = await import("@/server/services/automation-triggers");
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "contact.subscribed",
      contactId: contact.id,
      context: { source: contact.source ?? "manual" },
    });
  }
  for (const listId of listIds) {
    const { dispatchAutomationTrigger } = await import("@/server/services/automation-triggers");
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "contact.added_to_list",
      contactId: contact.id,
      context: { listId },
      triggerKeySuffix: listId,
    });
  }
  for (const tagId of tagIds) {
    const { dispatchAutomationTrigger } = await import("@/server/services/automation-triggers");
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "tag.added",
      contactId: contact.id,
      context: { tagId },
      triggerKeySuffix: tagId,
    });
  }

  return contact;
}

export async function updateContact(params: {
  organizationId: string;
  userId: string;
  contactId: string;
  input: ContactUpdateInput;
}) {
  const existing = await prisma.contact.findFirst({
    where: { id: params.contactId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("Contact not found");

  if (params.input.email) {
    const email = normalizeEmail(params.input.email);
    const conflict = await prisma.contact.findFirst({
      where: {
        organizationId: params.organizationId,
        email,
        NOT: { id: params.contactId },
      },
    });
    if (conflict) throw new ValidationError("A contact with this email already exists");
  }

  const tagIds = params.input.tagIds;
  const listIds = params.input.listIds;
  if (tagIds) await assertTagsBelongToOrg(params.organizationId, tagIds);
  if (listIds) await assertListsBelongToOrg(params.organizationId, listIds);

  const nextConsent = (params.input.consentStatus ?? existing.consentStatus) as ConsentStatus;
  const consentChanged = params.input.consentStatus && params.input.consentStatus !== existing.consentStatus;

  const contact = await prisma.$transaction(async (tx) => {
    await tx.contact.update({
      where: { id: params.contactId },
      data: {
        email: params.input.email ? normalizeEmail(params.input.email) : undefined,
        firstName: params.input.firstName === undefined ? undefined : params.input.firstName || null,
        lastName: params.input.lastName === undefined ? undefined : params.input.lastName || null,
        phone: params.input.phone === undefined ? undefined : params.input.phone || null,
        company: params.input.company === undefined ? undefined : params.input.company || null,
        address: params.input.address === undefined ? undefined : params.input.address || null,
        birthday:
          params.input.birthday === undefined ? undefined : parseOptionalDate(params.input.birthday),
        source: params.input.source === undefined ? undefined : params.input.source || null,
        status: params.input.status as ContactStatus | undefined,
        consentStatus: params.input.consentStatus as ConsentStatus | undefined,
        consentSource:
          params.input.consentSource === undefined ? undefined : params.input.consentSource || null,
        consentAt:
          params.input.consentAt === undefined
            ? consentChanged
              ? new Date()
              : undefined
            : parseOptionalDate(params.input.consentAt),
        customFields: params.input.customFields ?? undefined,
        suppressed: params.input.status === "suppressed" ? true : undefined,
        unsubscribedAt: params.input.status === "unsubscribed" ? new Date() : undefined,
        lastActivityAt: new Date(),
      },
    });

    if (tagIds) {
      await tx.contactTag.deleteMany({ where: { contactId: params.contactId } });
      if (tagIds.length) {
        await tx.contactTag.createMany({
          data: tagIds.map((tagId) => ({ contactId: params.contactId, tagId })),
          skipDuplicates: true,
        });
      }
    }

    if (listIds) {
      await tx.contactListMember.deleteMany({ where: { contactId: params.contactId } });
      if (listIds.length) {
        await tx.contactListMember.createMany({
          data: listIds.map((listId) => ({ contactId: params.contactId, listId })),
          skipDuplicates: true,
        });
      }
    }

    if (consentChanged) {
      await tx.consentEvent.create({
        data: {
          organizationId: params.organizationId,
          contactId: params.contactId,
          status: nextConsent,
          source: params.input.consentSource || "manual_update",
        },
      });
    }

    await tx.contactEvent.create({
      data: {
        organizationId: params.organizationId,
        contactId: params.contactId,
        type: "updated",
        title: "Contact updated",
      },
    });

    return tx.contact.findFirstOrThrow({
      where: { id: params.contactId },
      include: contactInclude,
    });
  });

  await writeAuditLog({
    action: "contact.updated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    resourceId: contact.id,
  });

  const { dispatchOutboundWebhookEvent } = await import("@/server/services/outbound-webhooks");
  void dispatchOutboundWebhookEvent({
    organizationId: params.organizationId,
    eventType: "contact.updated",
    data: {
      id: contact.id,
      email: contact.email,
      status: contact.status,
    },
  });

  const { dispatchAutomationTrigger, exitAutomationsForUnsubscribedContact } = await import(
    "@/server/services/automation-triggers"
  );

  if (params.input.status === "unsubscribed" || params.input.consentStatus === "opted_out") {
    void dispatchOutboundWebhookEvent({
      organizationId: params.organizationId,
      eventType: "contact.unsubscribed",
      data: {
        id: contact.id,
        email: contact.email,
        status: contact.status,
      },
    });
    void exitAutomationsForUnsubscribedContact({
      organizationId: params.organizationId,
      contactId: contact.id,
    });
  }

  if (existing.status !== "subscribed" && contact.status === "subscribed") {
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "contact.subscribed",
      contactId: contact.id,
      context: { source: "status_update" },
    });
  }

  if (params.input.customFields) {
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "custom_field.updated",
      contactId: contact.id,
      context: { fields: Object.keys(params.input.customFields) },
      triggerKeySuffix: Object.keys(params.input.customFields).sort().join(","),
    });
  }

  return contact;
}

export async function deleteContacts(params: {
  organizationId: string;
  userId: string;
  contactIds: string[];
}) {
  const result = await prisma.contact.deleteMany({
    where: {
      organizationId: params.organizationId,
      id: { in: params.contactIds },
    },
  });

  await writeAuditLog({
    action: "contact.bulk_deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    metadata: { count: result.count, contactIds: params.contactIds },
  });

  return result;
}

export async function bulkAssignTags(params: {
  organizationId: string;
  userId: string;
  contactIds: string[];
  tagIds: string[];
}) {
  await assertTagsBelongToOrg(params.organizationId, params.tagIds);
  const contacts = await prisma.contact.findMany({
    where: { organizationId: params.organizationId, id: { in: params.contactIds } },
    select: { id: true },
  });
  if (contacts.length !== params.contactIds.length) {
    throw new ValidationError("One or more contacts were not found in this workspace");
  }

  await prisma.contactTag.createMany({
    data: contacts.flatMap((contact) =>
      params.tagIds.map((tagId) => ({ contactId: contact.id, tagId })),
    ),
    skipDuplicates: true,
  });

  await writeAuditLog({
    action: "contact.bulk_tagged",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    metadata: { contactIds: params.contactIds, tagIds: params.tagIds },
  });
}

export async function bulkAssignLists(params: {
  organizationId: string;
  userId: string;
  contactIds: string[];
  listIds: string[];
}) {
  await assertListsBelongToOrg(params.organizationId, params.listIds);
  const contacts = await prisma.contact.findMany({
    where: { organizationId: params.organizationId, id: { in: params.contactIds } },
    select: { id: true },
  });
  if (contacts.length !== params.contactIds.length) {
    throw new ValidationError("One or more contacts were not found in this workspace");
  }

  await prisma.contactListMember.createMany({
    data: contacts.flatMap((contact) =>
      params.listIds.map((listId) => ({ contactId: contact.id, listId })),
    ),
    skipDuplicates: true,
  });

  await writeAuditLog({
    action: "contact.bulk_listed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    metadata: { contactIds: params.contactIds, listIds: params.listIds },
  });
}

export async function addContactNote(params: {
  organizationId: string;
  userId: string;
  contactId: string;
  body: string;
}) {
  const contact = await prisma.contact.findFirst({
    where: { id: params.contactId, organizationId: params.organizationId },
  });
  if (!contact) throw new NotFoundError("Contact not found");

  return prisma.contactNote.create({
    data: {
      organizationId: params.organizationId,
      contactId: params.contactId,
      authorId: params.userId,
      body: params.body,
    },
  });
}

export async function exportContactsCsv(organizationId: string, query: ContactListQuery) {
  const result = await listContacts(organizationId, {
    ...query,
    page: 1,
    pageSize: 10000,
  });

  const header = [
    "email",
    "firstName",
    "lastName",
    "phone",
    "company",
    "address",
    "birthday",
    "status",
    "consentStatus",
    "consentSource",
    "consentAt",
    "source",
    "suppressed",
    "tags",
    "lists",
    "createdAt",
    "lastActivityAt",
  ];

  const rows = result.items.map((contact) =>
    [
      contact.email,
      contact.firstName ?? "",
      contact.lastName ?? "",
      contact.phone ?? "",
      contact.company ?? "",
      contact.address ?? "",
      contact.birthday?.toISOString().slice(0, 10) ?? "",
      contact.status,
      contact.consentStatus,
      contact.consentSource ?? "",
      contact.consentAt?.toISOString() ?? "",
      contact.source ?? "",
      contact.suppressed ? "true" : "false",
      contact.tagAssignments.map((t) => t.tag.name).join("|"),
      contact.listMemberships.map((l) => l.list.name).join("|"),
      contact.createdAt.toISOString(),
      contact.lastActivityAt?.toISOString() ?? "",
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );

  return `${header.join(",")}\n${rows.join("\n")}\n`;
}

export async function getAudienceOverview(organizationId: string) {
  const [total, subscribed, unsubscribed, suppressed, bounced, lists, tags, segments, recent] =
    await Promise.all([
      prisma.contact.count({ where: { organizationId } }),
      prisma.contact.count({ where: { organizationId, status: "subscribed", suppressed: false } }),
      prisma.contact.count({ where: { organizationId, status: "unsubscribed" } }),
      prisma.contact.count({ where: { organizationId, suppressed: true } }),
      prisma.contact.count({ where: { organizationId, status: "bounced" } }),
      prisma.contactList.count({ where: { organizationId } }),
      prisma.tag.count({ where: { organizationId } }),
      prisma.segment.count({ where: { organizationId } }),
      prisma.contact.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

  return {
    totals: { total, subscribed, unsubscribed, suppressed, bounced, lists, tags, segments },
    recent,
  };
}
