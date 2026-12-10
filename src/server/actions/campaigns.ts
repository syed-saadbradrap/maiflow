"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWorkspace, requireWorkspacePermission } from "@/lib/auth/session";
import { actionError } from "@/lib/actions/action-error";
import {
  audienceConfigSchema,
  campaignInputSchema,
  campaignUpdateSchema,
  confirmSendSchema,
  providerConfigSchema,
  scheduleCampaignSchema,
} from "@/lib/validations/campaigns";
import {
  cancelCampaign,
  cancelSchedule,
  confirmAndSendCampaign,
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  getCampaign,
  getCampaignProgress,
  listCampaigns,
  pauseCampaign,
  previewCampaignAudience,
  resumeCampaign,
  retryFailedCampaignRecipients,
  scheduleCampaign,
  updateCampaign,
} from "@/server/services/campaigns";
import {
  deleteEmailProvider,
  ensureDevelopmentProvider,
  listEmailProviders,
  testEmailProvider,
  upsertEmailProvider,
} from "@/server/services/email-providers";
import { prisma } from "@/lib/db/prisma";

function revalidateCampaigns(campaignId?: string) {
  // Avoid revalidatePath("/campaigns") — client list state gets wiped by remount.
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  if (campaignId) {
    revalidatePath(`/campaigns/${campaignId}`);
    revalidatePath(`/campaigns/${campaignId}/edit`);
    revalidatePath(`/campaigns/${campaignId}/design`);
    revalidatePath(`/campaigns/${campaignId}/report`);
  }
}

export async function listCampaignsAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listCampaigns(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getCampaign(workspace.organizationId, campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createCampaignAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:write");
    const input = campaignInputSchema.parse(raw);
    const data = await createCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidateCampaigns(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateCampaignAction(campaignId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:write");
    const input = campaignUpdateSchema.parse(raw);
    const data = await updateCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
      input,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function duplicateCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:write");
    const data = await duplicateCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:write");
    await deleteCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function previewAudienceAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const audienceConfig = audienceConfigSchema.parse(raw);
    const data = await previewCampaignAudience({
      organizationId: workspace.organizationId,
      audienceConfig,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function scheduleCampaignAction(campaignId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const input = scheduleCampaignSchema.parse(raw);
    const data = await scheduleCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
      scheduledAt: input.scheduledAt,
      timezone: input.timezone,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelScheduleAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const data = await cancelSchedule({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function confirmSendCampaignAction(campaignId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const input = confirmSendSchema.parse(raw);
    const data = await confirmAndSendCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
      providerConfigId: input.providerConfigId,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function pauseCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const data = await pauseCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function resumeCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const data = await resumeCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function retryFailedCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const data = await retryFailedCampaignRecipients({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelCampaignAction(campaignId: string) {
  try {
    const workspace = await requireWorkspacePermission("campaigns:send");
    const data = await cancelCampaign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
    });
    revalidateCampaigns(campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getCampaignProgressAction(campaignId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getCampaignProgress(workspace.organizationId, campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function listProvidersAction() {
  try {
    const workspace = await requireWorkspace();
    await ensureDevelopmentProvider(workspace.organizationId);
    const data = await listEmailProviders(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function upsertProviderAction(raw: unknown, providerId?: string) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    const input = providerConfigSchema.parse(raw);
    const data = await upsertEmailProvider({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      providerId,
      input,
    });
    revalidatePath("/settings");
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteProviderAction(providerId: string) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    await deleteEmailProvider({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      providerId,
    });
    revalidatePath("/settings");
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function testProviderAction(providerId: string) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    const data = await testEmailProvider({
      organizationId: workspace.organizationId,
      providerId,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateSendingSettingsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    const parsed = campaignSettingsSchema.parse(raw);
    const data = await prisma.organizationSettings.upsert({
      where: { organizationId: workspace.organizationId },
      update: parsed,
      create: {
        organizationId: workspace.organizationId,
        ...parsed,
      },
    });
    revalidatePath("/settings");
    revalidatePath("/campaigns");
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

const campaignSettingsSchema = z.object({
  fromName: z.string().trim().max(120).optional().nullable(),
  fromEmail: z.string().trim().email().optional().nullable().or(z.literal("")),
  replyToEmail: z.string().trim().email().optional().nullable().or(z.literal("")),
  companyName: z.string().trim().max(160).optional().nullable(),
  mailingAddress: z.string().trim().max(500).optional().nullable(),
  timezone: z.string().trim().max(64).optional(),
  campaignBatchSize: z.number().int().min(10).max(1000).optional(),
  campaignRatePerSecond: z.number().int().min(1).max(100).optional(),
  campaignWorkerConcurrency: z.number().int().min(1).max(20).optional(),
});
