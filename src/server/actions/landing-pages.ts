"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  landingPageInputSchema,
  landingPageUpdateSchema,
} from "@/lib/validations/landing-pages";
import {
  createLandingPage,
  deleteLandingPage,
  getLandingPage,
  listLandingPages,
  publishLandingPage,
  unpublishLandingPage,
  updateLandingPage,
} from "@/server/services/landing-pages";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

function revalidatePages(id?: string) {
  // Skip list path — client owns /landing-pages table state.
  if (id) {
    revalidatePath(`/landing-pages/${id}`);
    revalidatePath(`/landing-pages/${id}/edit`);
  }
}

export async function listLandingPagesAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listLandingPages(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getLandingPageAction(pageId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getLandingPage(workspace.organizationId, pageId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createLandingPageAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = landingPageInputSchema.parse(raw);
    const data = await createLandingPage({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidatePages(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateLandingPageAction(pageId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = landingPageUpdateSchema.parse(raw);
    const data = await updateLandingPage({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      pageId,
      input,
    });
    revalidatePages(pageId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function publishLandingPageAction(pageId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await publishLandingPage({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      pageId,
    });
    revalidatePages(pageId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function unpublishLandingPageAction(pageId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await unpublishLandingPage({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      pageId,
    });
    revalidatePages(pageId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteLandingPageAction(pageId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteLandingPage({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      pageId,
    });
    revalidatePages();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}
