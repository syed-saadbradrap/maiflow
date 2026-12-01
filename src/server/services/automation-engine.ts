import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { createLogger } from "@/lib/logger";
import { ValidationError } from "@/lib/errors";
import {
  getNode,
  getOutgoingEdges,
  getTriggerNode,
  isWorkflowDocument,
} from "@/lib/automations/document";
import type {
  ActionNode,
  AutomationTriggerType,
  WaitNode,
  WorkflowDocument,
  WorkflowNode,
} from "@/lib/automations/types";
import { evaluateCondition } from "@/server/services/automation-conditions";
import { enqueueAutomationAdvance } from "@/server/services/automation-queue";
import { createEmailProvider } from "@/lib/email/providers";
import { resolveProviderForSend } from "@/server/services/email-providers";
import { personalizeTemplate } from "@/lib/email/personalize";
import { renderMarketingEmail, buildListUnsubscribeHeaders } from "@/lib/email/compliance";
import { signUnsubscribeToken } from "@/lib/crypto/secrets";
import { delayUntilLocalTimeMs } from "@/lib/automations/timezone";

const log = createLogger("automation-engine");

function waitDurationMs(node: WaitNode, timezone = "UTC") {
  if (node.config.untilTime) {
    return delayUntilLocalTimeMs(String(node.config.untilTime), timezone);
  }
  if (node.config.durationMs) return Math.max(0, Number(node.config.durationMs));
  if (node.config.durationHours) return Math.max(0, Number(node.config.durationHours) * 3600_000);
  if (node.config.durationDays) return Math.max(0, Number(node.config.durationDays) * 86_400_000);
  return 0;
}

function resolveWorkflow(automation: {
  publishedJson: unknown;
  workflowJson: unknown;
}): WorkflowDocument {
  const published = automation.publishedJson;
  const draft = automation.workflowJson;
  if (isWorkflowDocument(published)) return published;
  if (isWorkflowDocument(draft)) return draft;
  throw new ValidationError("Automation workflow is invalid");
}

export async function enrollContactInAutomation(params: {
  organizationId: string;
  automationId: string;
  contactId: string;
  triggerType: AutomationTriggerType | string;
  triggerKey: string;
  context?: Record<string, unknown>;
}) {
  const automation = await prisma.automation.findFirst({
    where: {
      id: params.automationId,
      organizationId: params.organizationId,
      status: "active",
    },
  });
  if (!automation) return null;

  const contact = await prisma.contact.findFirst({
    where: { id: params.contactId, organizationId: params.organizationId },
  });
  if (!contact) return null;

  if (
    automation.exitOnUnsubscribe &&
    (contact.suppressed ||
      ["unsubscribed", "bounced", "complained", "suppressed", "cleaned"].includes(contact.status) ||
      contact.consentStatus === "opted_out")
  ) {
    return null;
  }

  const workflow = resolveWorkflow(automation);
  const trigger = getTriggerNode(workflow);
  if (!trigger) return null;

  // Duplicate prevention via unique (automationId, contactId, triggerKey)
  try {
    const enrollment = await prisma.automationEnrollment.create({
      data: {
        organizationId: params.organizationId,
        automationId: automation.id,
        contactId: contact.id,
        status: "active",
        workflowVersion: automation.version,
        currentNodeId: trigger.id,
        triggerType: params.triggerType,
        triggerKey: params.triggerKey,
        context: (params.context ?? {}) as Prisma.InputJsonValue,
      },
    });

    await prisma.automation.update({
      where: { id: automation.id },
      data: {
        enrolledCount: { increment: 1 },
        activeCount: { increment: 1 },
      },
    });

    await enqueueAutomationAdvance({
      organizationId: params.organizationId,
      enrollmentId: enrollment.id,
      jobId: `automation-start-${enrollment.id}`,
    });

    return enrollment;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      log.info(
        {
          automationId: params.automationId,
          contactId: params.contactId,
          triggerKey: params.triggerKey,
        },
        "Skipping duplicate automation enrollment",
      );
      return null;
    }
    throw error;
  }
}

export async function advanceEnrollment(params: {
  organizationId: string;
  enrollmentId: string;
}) {
  const enrollment = await prisma.automationEnrollment.findFirst({
    where: {
      id: params.enrollmentId,
      organizationId: params.organizationId,
    },
    include: { automation: true, contact: true },
  });
  if (!enrollment) return;
  if (!["active", "waiting"].includes(enrollment.status)) return;
  if (enrollment.automation.status !== "active") return;

  if (
    enrollment.automation.exitOnUnsubscribe &&
    (enrollment.contact.suppressed ||
      ["unsubscribed", "bounced", "complained", "suppressed", "cleaned"].includes(
        enrollment.contact.status,
      ) ||
      enrollment.contact.consentStatus === "opted_out")
  ) {
    await exitEnrollment(enrollment.id, "Contact unsubscribed or suppressed");
    return;
  }

  if (enrollment.waitingUntil && enrollment.waitingUntil.getTime() > Date.now()) {
    const delay = enrollment.waitingUntil.getTime() - Date.now();
    await enqueueAutomationAdvance({
      organizationId: params.organizationId,
      enrollmentId: enrollment.id,
      delayMs: delay,
      jobId: `automation-wait-${enrollment.id}-${enrollment.waitingUntil.getTime()}`,
    });
    return;
  }

  // Elapsed wait: move pointer to the next node before continuing.
  if (enrollment.status === "waiting") {
    await resumeWaitIfNeeded({
      organizationId: params.organizationId,
      enrollmentId: enrollment.id,
    });
  }

  const refreshed = await prisma.automationEnrollment.findUnique({
    where: { id: enrollment.id },
  });
  if (!refreshed || !["active", "waiting"].includes(refreshed.status)) return;

  const workflow = resolveWorkflow(enrollment.automation);
  let nodeId = refreshed.currentNodeId ?? getTriggerNode(workflow)?.id;
  if (!nodeId) {
    await failEnrollment(enrollment.id, "Missing current node");
    return;
  }

  let steps = 0;
  const maxSteps = enrollment.automation.maxStepsPerRun || workflow.settings.maxStepsPerRun || 100;

  while (steps < maxSteps) {
    steps += 1;
    const latest = await prisma.automationEnrollment.findUnique({ where: { id: enrollment.id } });
    if (!latest || latest.status !== "active") return;
    if (enrollment.automation.status !== "active") return;

    const node = getNode(workflow, nodeId);
    if (!node) {
      await failEnrollment(enrollment.id, `Unknown node ${nodeId}`);
      return;
    }

    // Skip re-executing an elapsed wait node if somehow still current.
    if (node.type === "wait" && latest.waitingUntil && latest.waitingUntil.getTime() <= Date.now()) {
      const edges = getOutgoingEdges(workflow, node.id, "default");
      nodeId = edges[0]?.target ?? "";
      if (!nodeId) {
        await completeEnrollment(enrollment.id);
        return;
      }
      await prisma.automationEnrollment.update({
        where: { id: enrollment.id },
        data: {
          currentNodeId: nodeId,
          status: "active",
          waitingUntil: null,
          stepsExecuted: { increment: 1 },
        },
      });
      continue;
    }

    const result = await executeNode({
      organizationId: params.organizationId,
      enrollmentId: enrollment.id,
      contactId: enrollment.contactId,
      automationId: enrollment.automationId,
      node,
      workflow,
      stepsExecuted: latest.stepsExecuted,
    });

    if (result.status === "waiting") {
      return;
    }

    if (result.status === "completed_workflow") {
      await completeEnrollment(enrollment.id);
      return;
    }

    if (result.status === "failed") {
      await failEnrollment(enrollment.id, result.error ?? "Step failed");
      return;
    }

    if (!result.nextNodeId) {
      await completeEnrollment(enrollment.id);
      return;
    }

    nodeId = result.nextNodeId;
    await prisma.automationEnrollment.update({
      where: { id: enrollment.id },
      data: {
        currentNodeId: nodeId,
        status: "active",
        waitingUntil: null,
        stepsExecuted: { increment: 1 },
      },
    });
  }

  await failEnrollment(enrollment.id, "Max steps exceeded (possible loop)");
}

async function executeNode(params: {
  organizationId: string;
  enrollmentId: string;
  contactId: string;
  automationId: string;
  node: WorkflowNode;
  workflow: WorkflowDocument;
  stepsExecuted: number;
}): Promise<{
  status: "continue" | "waiting" | "completed_workflow" | "failed";
  nextNodeId?: string;
  error?: string;
}> {
  const idempotencyKey = `${params.enrollmentId}:${params.node.id}:${params.stepsExecuted}`;

  const existing = await prisma.automationStepRun.findUnique({
    where: { idempotencyKey },
  });
  if (existing?.status === "completed") {
    const next = pickNext(params.workflow, params.node, existing.output);
    return { status: next ? "continue" : "completed_workflow", nextNodeId: next ?? undefined };
  }

  const stepRun = await prisma.automationStepRun.upsert({
    where: { idempotencyKey },
    create: {
      organizationId: params.organizationId,
      automationId: params.automationId,
      enrollmentId: params.enrollmentId,
      contactId: params.contactId,
      nodeId: params.node.id,
      nodeType: params.node.type,
      nodeKind: params.node.kind,
      status: "running",
      idempotencyKey,
      attempts: 1,
      startedAt: new Date(),
      input: params.node.config as Prisma.InputJsonValue,
    },
    update: {
      status: "running",
      attempts: { increment: 1 },
      startedAt: new Date(),
      errorMessage: null,
    },
  });

  try {
    if (params.node.type === "trigger") {
      const edges = getOutgoingEdges(params.workflow, params.node.id, "default");
      await completeStep(stepRun.id, { branch: "default" });
      return {
        status: "continue",
        nextNodeId: edges[0]?.target,
      };
    }

    if (params.node.type === "end" || params.node.kind === "end") {
      await completeStep(stepRun.id, { ended: true });
      return { status: "completed_workflow" };
    }

    if (params.node.type === "wait") {
      const delayMs = waitDurationMs(
        params.node,
        params.workflow.settings.timezone || "UTC",
      );
      const waitingUntil = new Date(Date.now() + delayMs);
      await prisma.automationEnrollment.update({
        where: { id: params.enrollmentId },
        data: {
          status: "waiting",
          waitingUntil,
          currentNodeId: params.node.id,
        },
      });
      await prisma.automationStepRun.update({
        where: { id: stepRun.id },
        data: {
          status: "waiting",
          output: { waitingUntil: waitingUntil.toISOString(), delayMs },
        },
      });
      await enqueueAutomationAdvance({
        organizationId: params.organizationId,
        enrollmentId: params.enrollmentId,
        delayMs,
        jobId: `automation-wait-${params.enrollmentId}-${waitingUntil.getTime()}`,
      });

      // After wait completes, continue to next node
      // Store next node pointer in enrollment by moving past wait when delay fires:
      // when advance runs again and waitingUntil <= now, execute wait as pass-through.
      if (delayMs <= 0) {
        await completeStep(stepRun.id, { waitedMs: 0 });
        const edges = getOutgoingEdges(params.workflow, params.node.id, "default");
        return { status: "continue", nextNodeId: edges[0]?.target };
      }
      return { status: "waiting" };
    }

    if (params.node.type === "condition") {
      const passed = await evaluateCondition({
        organizationId: params.organizationId,
        contactId: params.contactId,
        node: params.node,
      });
      const handle = passed ? "yes" : "no";
      const edges = getOutgoingEdges(params.workflow, params.node.id, handle);
      await completeStep(stepRun.id, { passed, branch: handle });
      return {
        status: edges[0]?.target ? "continue" : "completed_workflow",
        nextNodeId: edges[0]?.target,
      };
    }

    if (params.node.type === "action") {
      const output = await executeAction({
        organizationId: params.organizationId,
        contactId: params.contactId,
        automationId: params.automationId,
        enrollmentId: params.enrollmentId,
        node: params.node,
      });
      await completeStep(stepRun.id, output);
      if (params.node.kind === "send_email") {
        await prisma.automationEnrollment.update({
          where: { id: params.enrollmentId },
          data: { emailsSent: { increment: 1 } },
        });
        await prisma.automation.update({
          where: { id: params.automationId },
          data: { emailsSent: { increment: 1 } },
        });
      }
      const edges = getOutgoingEdges(params.workflow, params.node.id, "default");
      return {
        status: edges[0]?.target ? "continue" : "completed_workflow",
        nextNodeId: edges[0]?.target,
      };
    }

    return { status: "failed", error: `Unsupported node type ${(params.node as WorkflowNode).type}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Step failed";
    await prisma.automationStepRun.update({
      where: { id: stepRun.id },
      data: {
        status: "failed",
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    return { status: "failed", error: message };
  }
}

function pickNext(workflow: WorkflowDocument, node: WorkflowNode, output: unknown) {
  const data = (output ?? {}) as { branch?: string };
  const handle = (data.branch as "yes" | "no" | "default" | undefined) ?? "default";
  return getOutgoingEdges(workflow, node.id, handle)[0]?.target ?? null;
}

async function completeStep(stepRunId: string, output: Record<string, unknown>) {
  await prisma.automationStepRun.update({
    where: { id: stepRunId },
    data: {
      status: "completed",
      output: output as Prisma.InputJsonValue,
      completedAt: new Date(),
    },
  });
}

async function executeAction(params: {
  organizationId: string;
  contactId: string;
  automationId: string;
  enrollmentId: string;
  node: ActionNode;
}) {
  const contact = await prisma.contact.findFirstOrThrow({
    where: { id: params.contactId, organizationId: params.organizationId },
  });
  const config = params.node.config ?? {};

  switch (params.node.kind) {
    case "add_tag": {
      const tag = await resolveTag(params.organizationId, config);
      await prisma.contactTag.upsert({
        where: { contactId_tagId: { contactId: contact.id, tagId: tag.id } },
        create: { contactId: contact.id, tagId: tag.id },
        update: {},
      });
      return { tagId: tag.id };
    }
    case "remove_tag": {
      const tag = await resolveTag(params.organizationId, config);
      await prisma.contactTag.deleteMany({
        where: { contactId: contact.id, tagId: tag.id },
      });
      return { tagId: tag.id, removed: true };
    }
    case "add_to_list": {
      const listId = String(config.listId ?? "");
      if (!listId) throw new ValidationError("listId is required");
      await prisma.contactListMember.upsert({
        where: { listId_contactId: { listId, contactId: contact.id } },
        create: { listId, contactId: contact.id },
        update: {},
      });
      return { listId };
    }
    case "remove_from_list": {
      const listId = String(config.listId ?? "");
      await prisma.contactListMember.deleteMany({
        where: { listId, contactId: contact.id },
      });
      return { listId, removed: true };
    }
    case "update_field": {
      const field = String(config.field ?? "");
      const value = config.value;
      const allowed = new Set([
        "firstName",
        "lastName",
        "phone",
        "company",
        "address",
        "source",
      ]);
      if (field === "customFields" && value && typeof value === "object") {
        const current = (contact.customFields ?? {}) as Record<string, unknown>;
        await prisma.contact.update({
          where: { id: contact.id },
          data: {
            customFields: {
              ...current,
              ...(value as Record<string, unknown>),
            } as Prisma.InputJsonValue,
          },
        });
        return { field, value };
      }
      if (!allowed.has(field)) throw new ValidationError(`Field ${field} cannot be updated`);
      await prisma.contact.update({
        where: { id: contact.id },
        data: { [field]: value == null ? null : String(value) },
      });
      return { field, value };
    }
    case "send_email": {
      if (
        contact.suppressed ||
        ["unsubscribed", "bounced", "complained", "suppressed", "cleaned"].includes(contact.status) ||
        contact.consentStatus === "opted_out"
      ) {
        throw new ValidationError("Contact is not eligible for email");
      }

      const settings = await prisma.organizationSettings.findUnique({
        where: { organizationId: params.organizationId },
      });
      const provider = await resolveProviderForSend({ organizationId: params.organizationId });
      const allowLiveSending =
        process.env.ENABLE_EMAIL_SENDING === "true" || provider.type === "development";
      const client = createEmailProvider({
        organizationId: params.organizationId,
        type: provider.type,
        secretsEncrypted: provider.secretsEncrypted,
        allowLiveSending,
      });

      const subjectTemplate = String(config.subject ?? "Automation email");
      const htmlTemplate = String(config.htmlContent ?? "<p>Hello {{first_name|there}}</p>");
      const unsubscribeUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/unsubscribe?token=${signUnsubscribeToken({
        organizationId: params.organizationId,
        contactId: contact.id,
        email: contact.email,
      })}`;

      const html = renderMarketingEmail({
        html: htmlTemplate,
        context: {
          first_name: contact.firstName,
          last_name: contact.lastName,
          email: contact.email,
          company: contact.company,
        },
        unsubscribeUrl,
        mailingAddress: settings?.mailingAddress || "123 Main St",
        companyName: settings?.companyName,
      });
      const subject = personalizeTemplate(subjectTemplate, {
        first_name: contact.firstName,
        last_name: contact.lastName,
        email: contact.email,
        company: contact.company,
      });

      const result = await client.send({
        to: { email: contact.email, name: [contact.firstName, contact.lastName].filter(Boolean).join(" ") || undefined },
        from: {
          email: settings?.fromEmail || "noreply@mailflow.local",
          name: settings?.fromName || "MailFlow",
        },
        subject,
        html,
        headers: buildListUnsubscribeHeaders(unsubscribeUrl),
        tags: {
          automationId: params.automationId,
          enrollmentId: params.enrollmentId,
          organizationId: params.organizationId,
        },
        idempotencyKey: `${params.enrollmentId}:${params.node.id}:email`,
      });

      if (!result.success) {
        throw new ValidationError(result.errorMessage || "Automation email failed");
      }

      await prisma.contactEvent.create({
        data: {
          organizationId: params.organizationId,
          contactId: contact.id,
          type: "automation_email_sent",
          title: "Automation email sent",
          description: subject,
          metadata: {
            automationId: params.automationId,
            enrollmentId: params.enrollmentId,
            messageId: result.messageId,
          },
        },
      });

      return { messageId: result.messageId, subject };
    }
    case "end":
      return { ended: true };
    case "wait":
      return { waited: true };
    default:
      throw new ValidationError(`Unsupported action ${params.node.kind}`);
  }
}

async function resolveTag(organizationId: string, config: Record<string, unknown>) {
  if (config.tagId) {
    const tag = await prisma.tag.findFirst({
      where: { id: String(config.tagId), organizationId },
    });
    if (!tag) throw new ValidationError("Tag not found");
    return tag;
  }
  const tagName = String(config.tagName ?? "").trim();
  if (!tagName) throw new ValidationError("tagId or tagName is required");
  return prisma.tag.upsert({
    where: {
      organizationId_name: { organizationId, name: tagName },
    },
    update: {},
    create: { organizationId, name: tagName },
  });
}

async function completeEnrollment(enrollmentId: string) {
  const enrollment = await prisma.automationEnrollment.update({
    where: { id: enrollmentId },
    data: {
      status: "completed",
      completedAt: new Date(),
      waitingUntil: null,
    },
  });
  await prisma.automation.update({
    where: { id: enrollment.automationId },
    data: {
      activeCount: { decrement: 1 },
      completedCount: { increment: 1 },
    },
  });
}

async function exitEnrollment(enrollmentId: string, reason: string) {
  const enrollment = await prisma.automationEnrollment.update({
    where: { id: enrollmentId },
    data: {
      status: "exited",
      exitedAt: new Date(),
      exitReason: reason,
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

async function failEnrollment(enrollmentId: string, reason: string) {
  const enrollment = await prisma.automationEnrollment.update({
    where: { id: enrollmentId },
    data: {
      status: "failed",
      failedAt: new Date(),
      lastError: reason,
      waitingUntil: null,
    },
  });
  await prisma.automation.update({
    where: { id: enrollment.automationId },
    data: {
      activeCount: { decrement: 1 },
      failedCount: { increment: 1 },
    },
  });
}

/**
 * When a wait resumes, the enrollment still points at the wait node.
 * Treat an elapsed wait as pass-through on the next advance.
 */
export async function resumeWaitIfNeeded(params: {
  organizationId: string;
  enrollmentId: string;
}) {
  const enrollment = await prisma.automationEnrollment.findFirst({
    where: { id: params.enrollmentId, organizationId: params.organizationId },
    include: { automation: true },
  });
  if (!enrollment || enrollment.status !== "waiting") return;
  if (enrollment.waitingUntil && enrollment.waitingUntil.getTime() > Date.now()) return;

  const workflow = resolveWorkflow(enrollment.automation);
  const node = enrollment.currentNodeId ? getNode(workflow, enrollment.currentNodeId) : null;
  if (!node || node.type !== "wait") {
    await prisma.automationEnrollment.update({
      where: { id: enrollment.id },
      data: { status: "active", waitingUntil: null },
    });
    return;
  }

  const edges = getOutgoingEdges(workflow, node.id, "default");
  await prisma.automationEnrollment.update({
    where: { id: enrollment.id },
    data: {
      status: "active",
      waitingUntil: null,
      currentNodeId: edges[0]?.target ?? enrollment.currentNodeId,
      stepsExecuted: { increment: 1 },
    },
  });
}
