import { prisma } from "@/lib/db/prisma";
import { createLogger } from "@/lib/logger";
import type { AutomationTriggerType } from "@/lib/automations/types";
import { getTriggerNode, isWorkflowDocument } from "@/lib/automations/document";
import { enrollContactInAutomation } from "@/server/services/automation-engine";

const log = createLogger("automation-triggers");

function matchesTriggerConfig(
  config: Record<string, unknown> | null | undefined,
  context: Record<string, unknown>,
) {
  if (!config || Object.keys(config).length === 0) return true;
  for (const [key, expected] of Object.entries(config)) {
    if (expected === undefined || expected === null || expected === "") continue;
    if (key === "field" && Array.isArray(context.fields)) {
      if (!context.fields.map(String).includes(String(expected))) return false;
      continue;
    }
    if (String(context[key] ?? "") !== String(expected)) return false;
  }
  return true;
}

export async function dispatchAutomationTrigger(params: {
  organizationId: string;
  triggerType: AutomationTriggerType;
  contactId: string;
  context?: Record<string, unknown>;
  triggerKeySuffix?: string;
}) {
  const context = params.context ?? {};
  const automations = await prisma.automation.findMany({
    where: {
      organizationId: params.organizationId,
      status: "active",
      triggerType: params.triggerType,
    },
  });

  for (const automation of automations) {
    const workflow = isWorkflowDocument(automation.publishedJson)
      ? automation.publishedJson
      : isWorkflowDocument(automation.workflowJson)
        ? automation.workflowJson
        : null;
    if (!workflow) continue;

    const trigger = getTriggerNode(workflow);
    if (!trigger || trigger.kind !== params.triggerType) continue;
    if (!matchesTriggerConfig(trigger.config, context)) continue;

    // Also honor automation-level triggerConfig for list/tag filters.
    const topConfig = (automation.triggerConfig ?? {}) as Record<string, unknown>;
    if (!matchesTriggerConfig(topConfig, context)) continue;

    const triggerKey = [
      params.triggerType,
      params.triggerKeySuffix ?? "",
      context.listId ?? "",
      context.tagId ?? "",
      context.eventName ?? "",
      context.field ?? "",
      automation.allowReentry ? String(Date.now()) : "once",
    ]
      .filter(Boolean)
      .join(":");

    try {
      await enrollContactInAutomation({
        organizationId: params.organizationId,
        automationId: automation.id,
        contactId: params.contactId,
        triggerType: params.triggerType,
        triggerKey,
        context,
      });
    } catch (error) {
      log.error(
        { err: error, automationId: automation.id, contactId: params.contactId },
        "Failed to enroll contact in automation",
      );
    }
  }
}

export async function scanDateBasedAutomations(now = new Date()) {
  const automations = await prisma.automation.findMany({
    where: { status: "active", triggerType: "date_based" },
  });

  let enrolled = 0;
  for (const automation of automations) {
    const workflow = isWorkflowDocument(automation.publishedJson)
      ? automation.publishedJson
      : isWorkflowDocument(automation.workflowJson)
        ? automation.workflowJson
        : null;
    if (!workflow) continue;
    const trigger = getTriggerNode(workflow);
    if (!trigger || trigger.kind !== "date_based") continue;

    const field = String(trigger.config.field ?? "birthday");
    const timezone = automation.timezone || workflow.settings.timezone || "UTC";
    const { localDateKey, isSameLocalMonthDay } = await import("@/lib/automations/timezone");
    const dayKey = localDateKey(now, timezone);

    const contacts = await prisma.contact.findMany({
      where: {
        organizationId: automation.organizationId,
        status: "subscribed",
        suppressed: false,
        ...(field === "birthday" ? { birthday: { not: null } } : {}),
      },
      take: 500,
    });

    for (const contact of contacts) {
      let matches = false;
      if (field === "birthday" && contact.birthday) {
        matches = isSameLocalMonthDay(contact.birthday, timezone, now);
      } else {
        const custom = (contact.customFields ?? {}) as Record<string, unknown>;
        const raw = custom[field];
        if (typeof raw === "string" || raw instanceof Date) {
          const date = raw instanceof Date ? raw : new Date(raw);
          if (!Number.isNaN(date.getTime())) {
            matches = isSameLocalMonthDay(date, timezone, now);
          }
        }
      }
      if (!matches) continue;

      const result = await enrollContactInAutomation({
        organizationId: automation.organizationId,
        automationId: automation.id,
        contactId: contact.id,
        triggerType: "date_based",
        triggerKey: `date_based:${field}:${dayKey}`,
        context: { field, dayKey },
      });
      if (result) enrolled += 1;
    }
  }

  log.info({ enrolled, scanned: automations.length }, "Date-based automation scan complete");
  return { enrolled, scanned: automations.length };
}

export async function exitAutomationsForUnsubscribedContact(params: {
  organizationId: string;
  contactId: string;
}) {
  const active = await prisma.automationEnrollment.findMany({
    where: {
      organizationId: params.organizationId,
      contactId: params.contactId,
      status: { in: ["active", "waiting"] },
      automation: { exitOnUnsubscribe: true },
    },
    select: { id: true, automationId: true },
  });

  for (const enrollment of active) {
    await prisma.automationEnrollment.update({
      where: { id: enrollment.id },
      data: {
        status: "exited",
        exitedAt: new Date(),
        exitReason: "Contact unsubscribed",
        waitingUntil: null,
      },
    });
    await prisma.automation.update({
      where: { id: enrollment.automationId },
      data: {
        activeCount: { decrement: 1 },
        exitedCount: { increment: 1 },
      },
    });
  }
}
