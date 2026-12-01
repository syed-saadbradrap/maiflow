import { prisma } from "@/lib/db/prisma";
import type { ConditionNode } from "@/lib/automations/types";

export async function evaluateCondition(params: {
  organizationId: string;
  contactId: string;
  node: ConditionNode;
}): Promise<boolean> {
  const contact = await prisma.contact.findFirst({
    where: { id: params.contactId, organizationId: params.organizationId },
    include: {
      tagAssignments: { include: { tag: true } },
      listMemberships: true,
      events: {
        where: { type: { in: ["email_opened", "link_clicked", "campaign_sent"] } },
        orderBy: { createdAt: "desc" },
        take: 50,
      },
    },
  });
  if (!contact) return false;

  const config = params.node.config ?? {};

  switch (params.node.kind) {
    case "contact_field": {
      const field = String(config.field ?? "status");
      const expected = config.value;
      const actual = (contact as Record<string, unknown>)[field];
      const op = String(config.operator ?? "eq");
      if (op === "contains") return String(actual ?? "").includes(String(expected ?? ""));
      if (op === "neq") return String(actual ?? "") !== String(expected ?? "");
      return String(actual ?? "") === String(expected ?? "");
    }
    case "tag": {
      const tagId = config.tagId ? String(config.tagId) : null;
      const tagName = config.tagName ? String(config.tagName).toLowerCase() : null;
      return contact.tagAssignments.some((assignment) => {
        if (tagId && assignment.tagId === tagId) return true;
        if (tagName && assignment.tag.name.toLowerCase() === tagName) return true;
        return false;
      });
    }
    case "list_membership": {
      const listId = String(config.listId ?? "");
      return contact.listMemberships.some((membership) => membership.listId === listId);
    }
    case "email_opened": {
      return contact.events.some((event) => event.type === "email_opened");
    }
    case "link_clicked": {
      return contact.events.some((event) => event.type === "link_clicked");
    }
    case "engagement": {
      const days = Number(config.days ?? 30);
      const minOpens = Number(config.minOpens ?? 1);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const opens = contact.events.filter(
        (event) => event.type === "email_opened" && event.createdAt >= since,
      ).length;
      return opens >= minOpens;
    }
    case "date": {
      const field = String(config.field ?? "birthday");
      const { isSameLocalMonthDay } = await import("@/lib/automations/timezone");
      const timezone = String(config.timezone ?? "UTC");
      let value: Date | null = null;
      if (field === "birthday" && contact.birthday) value = contact.birthday;
      else {
        const raw = (contact.customFields as Record<string, unknown> | null)?.[field];
        if (raw instanceof Date) value = raw;
        else if (typeof raw === "string") {
          const parsed = new Date(raw);
          if (!Number.isNaN(parsed.getTime())) value = parsed;
        }
      }
      if (!value) return false;
      return isSameLocalMonthDay(value, timezone);
    }
    case "custom_field": {
      const key = String(config.key ?? "");
      const expected = config.value;
      const fields = (contact.customFields ?? {}) as Record<string, unknown>;
      return String(fields[key] ?? "") === String(expected ?? "");
    }
    default:
      return false;
  }
}
