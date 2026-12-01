import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";

export async function listTags(organizationId: string) {
  return prisma.tag.findMany({
    where: { organizationId },
    orderBy: { name: "asc" },
    include: { _count: { select: { contacts: true } } },
  });
}

export async function createTag(params: {
  organizationId: string;
  userId: string;
  name: string;
  color?: string;
}) {
  const existing = await prisma.tag.findUnique({
    where: {
      organizationId_name: {
        organizationId: params.organizationId,
        name: params.name,
      },
    },
  });
  if (existing) throw new ValidationError("A tag with this name already exists");

  const tag = await prisma.tag.create({
    data: {
      organizationId: params.organizationId,
      name: params.name,
      color: params.color ?? "#16a34a",
    },
  });

  await writeAuditLog({
    action: "tag.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "tag",
    resourceId: tag.id,
    metadata: { name: tag.name },
  });

  return tag;
}

export async function updateTag(params: {
  organizationId: string;
  userId: string;
  tagId: string;
  name: string;
  color?: string;
}) {
  const tag = await prisma.tag.findFirst({
    where: { id: params.tagId, organizationId: params.organizationId },
  });
  if (!tag) throw new NotFoundError("Tag not found");

  try {
    const updated = await prisma.tag.update({
      where: { id: params.tagId },
      data: {
        name: params.name,
        color: params.color,
      },
    });

    await writeAuditLog({
      action: "tag.updated",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "tag",
      resourceId: updated.id,
    });

    return updated;
  } catch {
    throw new ValidationError("A tag with this name already exists");
  }
}

export async function deleteTag(params: {
  organizationId: string;
  userId: string;
  tagId: string;
}) {
  const tag = await prisma.tag.findFirst({
    where: { id: params.tagId, organizationId: params.organizationId },
  });
  if (!tag) throw new NotFoundError("Tag not found");

  await prisma.tag.delete({ where: { id: params.tagId } });

  await writeAuditLog({
    action: "tag.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "tag",
    resourceId: params.tagId,
    metadata: { name: tag.name },
  });
}

export async function assignTagsToContact(params: {
  organizationId: string;
  userId: string;
  contactId: string;
  tagIds: string[];
}) {
  const contact = await prisma.contact.findFirst({
    where: { id: params.contactId, organizationId: params.organizationId },
  });
  if (!contact) throw new NotFoundError("Contact not found");

  const tags = await prisma.tag.findMany({
    where: { organizationId: params.organizationId, id: { in: params.tagIds } },
  });
  if (tags.length !== params.tagIds.length) {
    throw new ValidationError("One or more tags were not found in this workspace");
  }

  await prisma.contactTag.createMany({
    data: params.tagIds.map((tagId) => ({ contactId: params.contactId, tagId })),
    skipDuplicates: true,
  });

  await writeAuditLog({
    action: "contact.tags_assigned",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    resourceId: params.contactId,
    metadata: { tagIds: params.tagIds },
  });

  const { dispatchAutomationTrigger } = await import("@/server/services/automation-triggers");
  for (const tag of tags) {
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "tag.added",
      contactId: params.contactId,
      context: { tagId: tag.id, tagName: tag.name },
      triggerKeySuffix: tag.id,
    });
  }
}

export async function removeTagsFromContact(params: {
  organizationId: string;
  userId: string;
  contactId: string;
  tagIds: string[];
}) {
  const contact = await prisma.contact.findFirst({
    where: { id: params.contactId, organizationId: params.organizationId },
  });
  if (!contact) throw new NotFoundError("Contact not found");

  await prisma.contactTag.deleteMany({
    where: {
      contactId: params.contactId,
      tagId: { in: params.tagIds },
      tag: { organizationId: params.organizationId },
    },
  });

  await writeAuditLog({
    action: "contact.tags_removed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact",
    resourceId: params.contactId,
    metadata: { tagIds: params.tagIds },
  });
}
