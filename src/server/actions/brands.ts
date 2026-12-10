"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspacePermission } from "@/lib/auth/session";
import { actionError } from "@/lib/actions/action-error";
import { brandInputSchema, brandUpdateSchema } from "@/lib/validations/brands";
import {
  createBrand,
  deleteBrand,
  listBrands,
  setDefaultBrand,
  updateBrand,
} from "@/server/services/brands";

function revalidateBrands() {
  for (const path of [
    "/dashboard",
    "/settings/brands",
    "/campaigns",
    "/campaigns/new",
  ]) {
    revalidatePath(path);
  }
}

export async function listBrandsAction() {
  try {
    const workspace = await requireWorkspacePermission("settings:read");
    const data = await listBrands(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createBrandAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    const input = brandInputSchema.parse(raw);
    const data = await createBrand({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidateBrands();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateBrandAction(brandId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    const input = brandUpdateSchema.parse(raw);
    const data = await updateBrand({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      brandId,
      input,
    });
    revalidateBrands();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteBrandAction(brandId: string) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    await deleteBrand({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      brandId,
    });
    revalidateBrands();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function setDefaultBrandAction(brandId: string) {
  try {
    const workspace = await requireWorkspacePermission("settings:write");
    const data = await setDefaultBrand({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      brandId,
    });
    revalidateBrands();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}