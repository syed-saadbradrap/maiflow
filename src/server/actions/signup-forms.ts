"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth/session";
import { actionError } from "@/lib/actions/action-error";
import {
  signupFormInputSchema,
  signupFormUpdateSchema,
} from "@/lib/validations/signup-forms";
import {
  createSignupForm,
  deleteSignupForm,
  getSignupForm,
  listSignupForms,
  publishSignupForm,
  unpublishSignupForm,
  updateSignupForm,
} from "@/server/services/signup-forms";

function revalidateForms(id?: string) {
  // Skip list path — client owns /signup-forms table state.
  if (id) {
    revalidatePath(`/signup-forms/${id}`);
    revalidatePath(`/signup-forms/${id}/edit`);
  }
}

export async function listSignupFormsAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listSignupForms(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getSignupFormAction(formId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getSignupForm(workspace.organizationId, formId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createSignupFormAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = signupFormInputSchema.parse(raw);
    const data = await createSignupForm({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidateForms(data.id);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateSignupFormAction(formId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = signupFormUpdateSchema.parse(raw);
    const data = await updateSignupForm({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      formId,
      input,
    });
    revalidateForms(formId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function publishSignupFormAction(formId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await publishSignupForm({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      formId,
    });
    revalidateForms(formId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function unpublishSignupFormAction(formId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await unpublishSignupForm({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      formId,
    });
    revalidateForms(formId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteSignupFormAction(formId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteSignupForm({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      formId,
    });
    revalidateForms();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}
