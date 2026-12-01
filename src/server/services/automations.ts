import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import {
  getTriggerNode,
  isWorkflowDocument,
  validateWorkflow,
  createEmptyWorkflow,
} from "@/lib/automations/document";
import { getAutomationStarters } from "@/lib/automations/templates";
import type { AutomationInput } from "@/lib/validations/automations";
import type { WorkflowDocument } from "@/lib/automations/types";
import { enrollContactInAutomation } from "@/server/services/automation-engine";

function asWorkflow(value: unknown): WorkflowDocument {
  if (!isWorkflowDocument(value)) throw new ValidationError("Invalid workflow document");
  return value;
}

export async function listAutomations(organizationId: string) {
  return prisma.automation.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getAutomation(organizationId: string, automationId: string) {
  const automation = await prisma.automation.findFirst({
    where: { id: automationId, organizationId },
    include: {
      enrollments: {
        take: 25,
        orderBy: { enrolledAt: "desc" },
        include: {
          contact: { select: { id: true, email: true, firstName: true, lastName: true } },
        },
      },
      stepRuns: {
        take: 25,
        orderBy: { createdAt: "desc" },
      },
      versions: {
        take: 10,
        orderBy: { version: "desc" },
      },
    },
  });
  if (!automation) throw new NotFoundError("Automation not found");
  return automation;
}

export async function getAutomationAnalytics(organizationId: string, automationId: string) {
  const automation = await getAutomation(organizationId, automationId);
  const [active, waiting, completed, exited, failed] = await Promise.all([
    prisma.automationEnrollment.count({
      where: { automationId, organizationId, status: "active" },
    }),
    prisma.automationEnrollment.count({
      where: { automationId, organizationId, status: "waiting" },
    }),
    prisma.automationEnrollment.count({
      where: { automationId, organizationId, status: "completed" },
    }),
    prisma.automationEnrollment.count({
      where: { automationId, organizationId, status: "exited" },
    }),
    prisma.automationEnrollment.count({
      where: { automationId, organizationId, status: "failed" },
    }),
  ]);

  return {
    automationId,
    enrolled: automation.enrolledCount,
    active: active + waiting,
    waiting,
    completed,
    exited,
    failed,
    emailsSent: automation.emailsSent,
    emailsOpened: automation.emailsOpened,
    emailsClicked: automation.emailsClicked,
    dropOffs: exited + failed,
  };
}

export async function createAutomation(params: {
  organizationId: string;
  userId: string;
  input: AutomationInput;
}) {
  const { assertWithinAutomationLimit } = await import("@/server/services/entitlements");
  await assertWithinAutomationLimit(params.organizationId);

  const workflow = asWorkflow(params.input.workflowJson);
  const errors = validateWorkflow(workflow);
  if (errors.length) throw new ValidationError(errors.join("; "));
  const trigger = getTriggerNode(workflow);

  try {
    const automation = await prisma.automation.create({
      data: {
        organizationId: params.organizationId,
        createdById: params.userId,
        name: params.input.name,
        description: params.input.description || null,
        status: "draft",
        triggerType: trigger?.kind ?? params.input.triggerType,
        triggerConfig: (params.input.triggerConfig ??
          trigger?.config ??
          {}) as Prisma.InputJsonValue,
        workflowJson: workflow as unknown as Prisma.InputJsonValue,
        timezone: params.input.timezone,
        allowReentry: params.input.allowReentry,
        exitOnUnsubscribe: params.input.exitOnUnsubscribe,
        maxStepsPerRun: params.input.maxStepsPerRun,
        version: 1,
      },
    });

    await prisma.automationVersion.create({
      data: {
        organizationId: params.organizationId,
        automationId: automation.id,
        version: 1,
        workflowJson: workflow as unknown as Prisma.InputJsonValue,
        createdById: params.userId,
        note: "Initial draft",
      },
    });

    await writeAuditLog({
      action: "automation.created",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "automation",
      resourceId: automation.id,
    });

    return automation;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ValidationError("An automation with this name already exists");
    }
    throw error;
  }
}

export async function updateAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
  input: Partial<AutomationInput>;
}) {
  const existing = await getAutomation(params.organizationId, params.automationId);
  if (["active"].includes(existing.status) && params.input.workflowJson) {
    // Allow editing draft copy while active keeps publishedJson
  }

  let workflowJson = params.input.workflowJson;
  let triggerType = params.input.triggerType;
  let triggerConfig = params.input.triggerConfig;

  if (workflowJson !== undefined) {
    const workflow = asWorkflow(workflowJson);
    const errors = validateWorkflow(workflow);
    if (errors.length) throw new ValidationError(errors.join("; "));
    const trigger = getTriggerNode(workflow);
    triggerType = trigger?.kind ?? triggerType;
    triggerConfig = (triggerConfig ?? trigger?.config ?? {}) as Record<string, unknown>;
    workflowJson = workflow;
  }

  const automation = await prisma.automation.update({
    where: { id: params.automationId },
    data: {
      name: params.input.name,
      description:
        params.input.description === undefined ? undefined : params.input.description || null,
      triggerType,
      triggerConfig:
        triggerConfig === undefined
          ? undefined
          : (triggerConfig as Prisma.InputJsonValue),
      workflowJson:
        workflowJson === undefined
          ? undefined
          : (workflowJson as Prisma.InputJsonValue),
      timezone: params.input.timezone,
      allowReentry: params.input.allowReentry,
      exitOnUnsubscribe: params.input.exitOnUnsubscribe,
      maxStepsPerRun: params.input.maxStepsPerRun,
    },
  });

  await writeAuditLog({
    action: "automation.updated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "automation",
    resourceId: automation.id,
  });

  return automation;
}

export async function activateAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
}) {
  const existing = await getAutomation(params.organizationId, params.automationId);
  if (existing.status !== "active" && existing.status !== "paused") {
    const { assertWithinAutomationLimit } = await import("@/server/services/entitlements");
    await assertWithinAutomationLimit(params.organizationId);
  }
  const workflow = asWorkflow(existing.workflowJson);
  const errors = validateWorkflow(workflow);
  if (errors.length) throw new ValidationError(errors.join("; "));

  const nextVersion = existing.publishedJson ? existing.version + 1 : Math.max(existing.version, 1);
  const automation = await prisma.automation.update({
    where: { id: params.automationId },
    data: {
      status: "active",
      publishedJson: workflow as unknown as Prisma.InputJsonValue,
      version: nextVersion,
      activatedAt: new Date(),
      pausedAt: null,
      stoppedAt: null,
      triggerType: getTriggerNode(workflow)?.kind ?? existing.triggerType,
    },
  });

  await prisma.automationVersion.upsert({
    where: {
      automationId_version: {
        automationId: automation.id,
        version: nextVersion,
      },
    },
    create: {
      organizationId: params.organizationId,
      automationId: automation.id,
      version: nextVersion,
      workflowJson: workflow as unknown as Prisma.InputJsonValue,
      createdById: params.userId,
      note: "Activated",
    },
    update: {
      workflowJson: workflow as unknown as Prisma.InputJsonValue,
      createdById: params.userId,
      note: "Activated",
    },
  });

  await writeAuditLog({
    action: "automation.activated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "automation",
    resourceId: automation.id,
    metadata: { version: automation.version },
  });

  return automation;
}

export async function pauseAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
}) {
  const claimed = await prisma.automation.updateMany({
    where: {
      id: params.automationId,
      organizationId: params.organizationId,
      status: "active",
    },
    data: { status: "paused", pausedAt: new Date() },
  });
  if (!claimed.count) throw new ValidationError("Only active automations can be paused");
  await writeAuditLog({
    action: "automation.paused",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "automation",
    resourceId: params.automationId,
  });
  return getAutomation(params.organizationId, params.automationId);
}

export async function resumeAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
}) {
  const claimed = await prisma.automation.updateMany({
    where: {
      id: params.automationId,
      organizationId: params.organizationId,
      status: "paused",
    },
    data: { status: "active", pausedAt: null },
  });
  if (!claimed.count) throw new ValidationError("Only paused automations can be resumed");

  const waiting = await prisma.automationEnrollment.findMany({
    where: {
      automationId: params.automationId,
      organizationId: params.organizationId,
      status: { in: ["active", "waiting"] },
    },
    select: { id: true, waitingUntil: true },
    take: 500,
  });
  const { enqueueAutomationAdvance } = await import("@/server/services/automation-queue");
  for (const enrollment of waiting) {
    const delayMs =
      enrollment.waitingUntil && enrollment.waitingUntil.getTime() > Date.now()
        ? enrollment.waitingUntil.getTime() - Date.now()
        : 0;
    await enqueueAutomationAdvance({
      organizationId: params.organizationId,
      enrollmentId: enrollment.id,
      delayMs,
      jobId: `automation-resume-${enrollment.id}-${Date.now()}`,
    });
  }

  await writeAuditLog({
    action: "automation.resumed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "automation",
    resourceId: params.automationId,
  });
  return getAutomation(params.organizationId, params.automationId);
}

export async function stopAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
}) {
  await prisma.automation.updateMany({
    where: {
      id: params.automationId,
      organizationId: params.organizationId,
      status: { in: ["active", "paused", "draft"] },
    },
    data: { status: "stopped", stoppedAt: new Date() },
  });

  const cancelled = await prisma.automationEnrollment.updateMany({
    where: {
      automationId: params.automationId,
      organizationId: params.organizationId,
      status: { in: ["active", "waiting"] },
    },
    data: {
      status: "cancelled",
      exitedAt: new Date(),
      exitReason: "Automation stopped",
      waitingUntil: null,
    },
  });

  if (cancelled.count > 0) {
    await prisma.automation.update({
      where: { id: params.automationId },
      data: {
        activeCount: 0,
        exitedCount: { increment: cancelled.count },
      },
    });
  }

  await writeAuditLog({
    action: "automation.stopped",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "automation",
    resourceId: params.automationId,
  });

  return getAutomation(params.organizationId, params.automationId);
}

export async function deleteAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
}) {
  const existing = await getAutomation(params.organizationId, params.automationId);
  if (existing.status === "active") {
    throw new ValidationError("Stop the automation before deleting it");
  }
  await prisma.automation.delete({ where: { id: params.automationId } });
  await writeAuditLog({
    action: "automation.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "automation",
    resourceId: params.automationId,
  });
}

export async function duplicateAutomation(params: {
  organizationId: string;
  userId: string;
  automationId: string;
}) {
  const existing = await getAutomation(params.organizationId, params.automationId);
  let name = `${existing.name} (Copy)`;
  let i = 1;
  while (
    await prisma.automation.findFirst({
      where: { organizationId: params.organizationId, name },
    })
  ) {
    i += 1;
    name = `${existing.name} (Copy ${i})`;
  }

  return createAutomation({
    organizationId: params.organizationId,
    userId: params.userId,
    input: {
      name,
      description: existing.description,
      triggerType: existing.triggerType,
      triggerConfig: (existing.triggerConfig as Record<string, unknown>) ?? {},
      workflowJson: existing.workflowJson ?? createEmptyWorkflow(),
      timezone: existing.timezone,
      allowReentry: existing.allowReentry,
      exitOnUnsubscribe: existing.exitOnUnsubscribe,
      maxStepsPerRun: existing.maxStepsPerRun,
    },
  });
}

export async function createAutomationFromStarter(params: {
  organizationId: string;
  userId: string;
  starterKey: string;
  name?: string;
}) {
  const starter = getAutomationStarters().find((item) => item.key === params.starterKey);
  if (!starter) throw new ValidationError("Starter automation not found");
  return createAutomation({
    organizationId: params.organizationId,
    userId: params.userId,
    input: {
      name: params.name || starter.name,
      description: starter.description,
      triggerType: getTriggerNode(starter.document)?.kind ?? "manual",
      triggerConfig: getTriggerNode(starter.document)?.config ?? {},
      workflowJson: starter.document,
      timezone: "UTC",
      allowReentry: false,
      exitOnUnsubscribe: true,
      maxStepsPerRun: 100,
    },
  });
}

export async function manualEnrollContact(params: {
  organizationId: string;
  automationId: string;
  contactId: string;
  triggerKey?: string;
}) {
  const automation = await getAutomation(params.organizationId, params.automationId);
  if (automation.status !== "active") {
    throw new ValidationError("Automation must be active to enroll contacts");
  }
  if (automation.triggerType !== "manual" && !params.triggerKey) {
    // Allow manual enrollment override for testing active workflows
  }

  const enrollment = await enrollContactInAutomation({
    organizationId: params.organizationId,
    automationId: params.automationId,
    contactId: params.contactId,
    triggerType: "manual",
    triggerKey: params.triggerKey || `manual:${params.contactId}:${Date.now()}`,
    context: { source: "manual" },
  });

  if (!enrollment) {
    throw new ValidationError("Contact could not be enrolled (duplicate or ineligible)");
  }
  return enrollment;
}
