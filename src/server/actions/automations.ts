"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace, requireWorkspacePermission } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  automationInputSchema,
  automationUpdateSchema,
  enrollContactSchema,
} from "@/lib/validations/automations";
import {
  activateAutomation,
  createAutomation,
  createAutomationFromStarter,
  deleteAutomation,
  duplicateAutomation,
  getAutomation,
  getAutomationAnalytics,
  listAutomations,
  manualEnrollContact,
  pauseAutomation,
  resumeAutomation,
  stopAutomation,
  updateAutomation,
} from "@/server/services/automations";
import { dispatchAutomationTrigger } from "@/server/services/automation-triggers";
import { z } from "zod";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

function revalidateAutomations(id?: string) {
  // Skip /automations list — client owns that table state.
  revalidatePath("/dashboard");
  if (id) {
    revalidatePath(`/automations/${id}`);
    revalidatePath(`/automations/${id}/edit`);
  }
}

export async function listAutomationsAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listAutomations(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getAutomation(workspace.organizationId, automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getAutomationAnalyticsAction(automationId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getAutomationAnalytics(workspace.organizationId, automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createAutomationAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = automationInputSchema.parse(raw);
    const data = await createAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidateAutomations(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateAutomationAction(automationId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = automationUpdateSchema.parse(raw);
    const data = await updateAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
      input,
    });
    revalidateAutomations(automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createFromStarterAutomationAction(starterKey: string, name?: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await createAutomationFromStarter({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      starterKey,
      name,
    });
    revalidateAutomations(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function duplicateAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await duplicateAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
    });
    revalidateAutomations(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
    });
    revalidateAutomations();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function activateAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspacePermission("automations:manage");
    const data = await activateAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
    });
    revalidateAutomations(automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function pauseAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspacePermission("automations:manage");
    const data = await pauseAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
    });
    revalidateAutomations(automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function resumeAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspacePermission("automations:manage");
    const data = await resumeAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
    });
    revalidateAutomations(automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function stopAutomationAction(automationId: string) {
  try {
    const workspace = await requireWorkspacePermission("automations:manage");
    const data = await stopAutomation({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      automationId,
    });
    revalidateAutomations(automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function enrollContactAction(automationId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = enrollContactSchema.parse(raw);
    const data = await manualEnrollContact({
      organizationId: workspace.organizationId,
      automationId,
      contactId: input.contactId,
      triggerKey: input.triggerKey,
    });
    revalidateAutomations(automationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function fireIntegrationEventAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = z
      .object({
        contactId: z.string().min(1),
        eventName: z.string().trim().min(1).max(120),
        payload: z.record(z.string(), z.unknown()).optional(),
      })
      .parse(raw);

    await dispatchAutomationTrigger({
      organizationId: workspace.organizationId,
      triggerType: "integration.event",
      contactId: input.contactId,
      context: { eventName: input.eventName, ...(input.payload ?? {}) },
      triggerKeySuffix: `${input.eventName}:${Date.now()}`,
    });

    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}
