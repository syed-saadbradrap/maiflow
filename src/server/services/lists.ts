import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";

export async function listLists(organizationId: string) {
  const lists = await prisma.contactList.findMany({
    where: { organizationId },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { members: true } },
    },
  });
  return lists;
}

export async function getList(organizationId: string, listId: string) {
  const list = await prisma.contactList.findFirst({
    where: { id: listId, organizationId },
    include: {
      _count: { select: { members: true } },
      members: {
        take: 25,
        orderBy: { addedAt: "desc" },
        include: {
          contact: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              status: true,
            },
          },
        },
      },
    },
  });
  if (!list) throw new NotFoundError("List not found");

  const [subscribed, unsubscribed, suppressed] = await Promise.all([
    prisma.contactListMember.count({
      where: { listId, contact: { organizationId, status: "subscribed", suppressed: false } },
    }),
    prisma.contactListMember.count({
      where: { listId, contact: { organizationId, status: "unsubscribed" } },
    }),
    prisma.contactListMember.count({
      where: { listId, contact: { organizationId, suppressed: true } },
    }),
  ]);

  return {
    ...list,
    stats: {
      total: list._count.members,
      subscribed,
      unsubscribed,
      suppressed,
    },
  };
}

export async function createList(params: {
  organizationId: string;
  userId: string;
  name: string;
  description?: string | null;
}) {
  const existing = await prisma.contactList.findUnique({
    where: {
      organizationId_name: {
        organizationId: params.organizationId,
        name: params.name,
      },
    },
  });
  if (existing) throw new ValidationError("A list with this name already exists");

  const list = await prisma.contactList.create({
    data: {
      organizationId: params.organizationId,
      name: params.name,
      description: params.description || null,
    },
  });

  await writeAuditLog({
    action: "list.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "list",
    resourceId: list.id,
    metadata: { name: list.name },
  });

  return list;
}

export async function renameList(params: {
  organizationId: string;
  userId: string;
  listId: string;
  name: string;
  description?: string | null;
}) {
  const list = await prisma.contactList.findFirst({
    where: { id: params.listId, organizationId: params.organizationId },
  });
  if (!list) throw new NotFoundError("List not found");

  try {
    const updated = await prisma.contactList.update({
      where: { id: params.listId },
      data: {
        name: params.name,
        description: params.description === undefined ? undefined : params.description || null,
      },
    });

    await writeAuditLog({
      action: "list.updated",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "list",
      resourceId: updated.id,
    });

    return updated;
  } catch {
    throw new ValidationError("A list with this name already exists");
  }
}

export async function deleteList(params: {
  organizationId: string;
  userId: string;
  listId: string;
}) {
  const list = await prisma.contactList.findFirst({
    where: { id: params.listId, organizationId: params.organizationId },
  });
  if (!list) throw new NotFoundError("List not found");

  await prisma.contactList.delete({ where: { id: params.listId } });

  await writeAuditLog({
    action: "list.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "list",
    resourceId: params.listId,
    metadata: { name: list.name },
  });
}

export async function addContactsToList(params: {
  organizationId: string;
  userId: string;
  listId: string;
  contactIds: string[];
}) {
  const list = await prisma.contactList.findFirst({
    where: { id: params.listId, organizationId: params.organizationId },
  });
  if (!list) throw new NotFoundError("List not found");

  const contacts = await prisma.contact.findMany({
    where: { organizationId: params.organizationId, id: { in: params.contactIds } },
    select: { id: true },
  });
  if (contacts.length !== params.contactIds.length) {
    throw new ValidationError("One or more contacts were not found in this workspace");
  }

  await prisma.contactListMember.createMany({
    data: contacts.map((contact) => ({ listId: params.listId, contactId: contact.id })),
    skipDuplicates: true,
  });

  await writeAuditLog({
    action: "list.members_added",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "list",
    resourceId: params.listId,
    metadata: { contactIds: params.contactIds },
  });

  const { dispatchAutomationTrigger } = await import("@/server/services/automation-triggers");
  for (const contact of contacts) {
    void dispatchAutomationTrigger({
      organizationId: params.organizationId,
      triggerType: "contact.added_to_list",
      contactId: contact.id,
      context: { listId: params.listId, listName: list.name },
      triggerKeySuffix: params.listId,
    });
  }
}

export async function removeContactsFromList(params: {
  organizationId: string;
  userId: string;
  listId: string;
  contactIds: string[];
}) {
  const list = await prisma.contactList.findFirst({
    where: { id: params.listId, organizationId: params.organizationId },
  });
  if (!list) throw new NotFoundError("List not found");

  await prisma.contactListMember.deleteMany({
    where: {
      listId: params.listId,
      contactId: { in: params.contactIds },
      contact: { organizationId: params.organizationId },
    },
  });

  await writeAuditLog({
    action: "list.members_removed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "list",
    resourceId: params.listId,
    metadata: { contactIds: params.contactIds },
  });
}
