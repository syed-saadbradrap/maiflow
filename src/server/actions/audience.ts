"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/auth/session";
import { actionError } from "@/lib/actions/action-error";
import {
  bulkContactActionSchema,
  contactInputSchema,
  contactListQuerySchema,
  contactUpdateSchema,
  importMappingSchema,
  importOptionsSchema,
  listInputSchema,
  noteInputSchema,
  segmentInputSchema,
  tagInputSchema,
} from "@/lib/validations/audience";
import {
  addContactNote,
  bulkAssignLists,
  bulkAssignTags,
  createContact,
  deleteContacts,
  exportContactsCsv,
  getAudienceOverview,
  getContact,
  listContacts,
  updateContact,
} from "@/server/services/contacts";
import {
  addContactsToList,
  createList,
  deleteList,
  getList,
  listLists,
  removeContactsFromList,
  renameList,
} from "@/server/services/lists";
import {
  assignTagsToContact,
  createTag,
  deleteTag,
  listTags,
  removeTagsFromContact,
  updateTag,
} from "@/server/services/tags";
import {
  createSegment,
  deleteSegment,
  getSegment,
  listSegments,
  previewSegment,
  updateSegment,
} from "@/server/services/segments";
import {
  analyzeImport,
  createImportUpload,
  getImportForClient,
  startImport,
} from "@/server/services/imports";

function revalidateAudience() {
  // Invalidate related routes so soft navigation / router.refresh get fresh data.
  // Managers also refetch via list*Action so the open page updates immediately.
  for (const path of [
    "/dashboard",
    "/audience",
    "/contacts",
    "/lists",
    "/tags",
    "/segments",
    "/campaigns",
    "/campaigns/new",
  ]) {
    revalidatePath(path);
  }
}

export async function listContactsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const query = contactListQuerySchema.parse(raw ?? {});
    const data = await listContacts(workspace.organizationId, query);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getContactAction(contactId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getContact(workspace.organizationId, contactId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createContactAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = contactInputSchema.parse(raw);
    const data = await createContact({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateContactAction(contactId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = contactUpdateSchema.parse(raw);
    const data = await updateContact({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactId,
      input,
    });
    revalidateAudience();
    revalidatePath(`/contacts/${contactId}`);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteContactsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = bulkContactActionSchema.parse(raw);
    const data = await deleteContacts({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactIds: input.contactIds,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function bulkTagContactsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = bulkContactActionSchema.parse(raw);
    if (!input.tagIds?.length) {
      return { ok: false as const, message: "Select at least one tag", code: "VALIDATION_ERROR" };
    }
    await bulkAssignTags({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactIds: input.contactIds,
      tagIds: input.tagIds,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function bulkListContactsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = bulkContactActionSchema.parse(raw);
    if (!input.listIds?.length) {
      return { ok: false as const, message: "Select at least one list", code: "VALIDATION_ERROR" };
    }
    await bulkAssignLists({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactIds: input.contactIds,
      listIds: input.listIds,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function addContactNoteAction(contactId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = noteInputSchema.parse(raw);
    const data = await addContactNote({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactId,
      body: input.body,
    });
    revalidatePath(`/contacts/${contactId}`);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function exportContactsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const query = contactListQuerySchema.parse(raw ?? {});
    const csv = await exportContactsCsv(workspace.organizationId, query);
    return { ok: true as const, csv };
  } catch (error) {
    return actionError(error);
  }
}

export async function getAudienceOverviewAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await getAudienceOverview(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function listListsAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listLists(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getListAction(listId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getList(workspace.organizationId, listId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createListAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = listInputSchema.parse(raw);
    const data = await createList({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      name: input.name,
      description: input.description,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function renameListAction(listId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = listInputSchema.parse(raw);
    const data = await renameList({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      listId,
      name: input.name,
      description: input.description,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteListAction(listId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteList({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      listId,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function addContactsToListAction(listId: string, contactIds: string[]) {
  try {
    const workspace = await requireWorkspace();
    await addContactsToList({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      listId,
      contactIds,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function removeContactsFromListAction(listId: string, contactIds: string[]) {
  try {
    const workspace = await requireWorkspace();
    await removeContactsFromList({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      listId,
      contactIds,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function listTagsAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listTags(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createTagAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = tagInputSchema.parse(raw);
    const data = await createTag({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      name: input.name,
      color: input.color,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateTagAction(tagId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = tagInputSchema.parse(raw);
    const data = await updateTag({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      tagId,
      name: input.name,
      color: input.color,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteTagAction(tagId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteTag({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      tagId,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function assignTagsAction(contactId: string, tagIds: string[]) {
  try {
    const workspace = await requireWorkspace();
    await assignTagsToContact({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactId,
      tagIds,
    });
    revalidateAudience();
    revalidatePath(`/contacts/${contactId}`);
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function removeTagsAction(contactId: string, tagIds: string[]) {
  try {
    const workspace = await requireWorkspace();
    await removeTagsFromContact({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      contactId,
      tagIds,
    });
    revalidateAudience();
    revalidatePath(`/contacts/${contactId}`);
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function listSegmentsAction(options?: { withCounts?: boolean }) {
  try {
    const workspace = await requireWorkspace();
    const data = await listSegments(workspace.organizationId, {
      withCounts: options?.withCounts === true,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

/** One round-trip for campaign/contact pickers (id+name only — fast). */
export async function getAudiencePickerOptionsAction() {
  try {
    const workspace = await requireWorkspace();
    const [lists, tags, segments] = await Promise.all([
      listLists(workspace.organizationId),
      listTags(workspace.organizationId),
      listSegments(workspace.organizationId, { withCounts: false }),
    ]);
    return {
      ok: true as const,
      data: {
        lists: lists.map((l) => ({ id: l.id, name: l.name })),
        tags: tags.map((t) => ({
          id: t.id,
          name: t.name,
          color: t.color ?? "#16a34a",
        })),
        segments: segments.map((s) => ({ id: s.id, name: s.name })),
      },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function getSegmentAction(segmentId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getSegment(workspace.organizationId, segmentId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createSegmentAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = segmentInputSchema.parse(raw);
    const data = await createSegment({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      name: input.name,
      description: input.description,
      rules: input.rules,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateSegmentAction(segmentId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = segmentInputSchema.parse(raw);
    const data = await updateSegment({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      segmentId,
      name: input.name,
      description: input.description,
      rules: input.rules,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteSegmentAction(segmentId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteSegment({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      segmentId,
    });
    revalidateAudience();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function previewSegmentAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = segmentInputSchema.shape.rules.parse(raw);
    const data = await previewSegment(workspace.organizationId, input);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function uploadImportAction(formData: FormData) {
  try {
    const workspace = await requireWorkspace();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { ok: false as const, message: "Import file is required", code: "VALIDATION_ERROR" };
    }
    const content = Buffer.from(await file.arrayBuffer());
    const data = await createImportUpload({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      filename: file.name,
      content,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function analyzeImportAction(importId: string, mapping: unknown) {
  try {
    const workspace = await requireWorkspace();
    const parsedMapping = importMappingSchema.parse(mapping);
    const data = await analyzeImport({
      organizationId: workspace.organizationId,
      importId,
      mapping: parsedMapping,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function startImportAction(importId: string, mapping: unknown, options: unknown) {
  try {
    const workspace = await requireWorkspace();
    const parsedMapping = importMappingSchema.parse(mapping);
    const parsedOptions = importOptionsSchema.parse(options);
    const data = await startImport({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      importId,
      mapping: parsedMapping,
      options: parsedOptions,
    });
    revalidateAudience();
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getImportAction(importId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getImportForClient(workspace.organizationId, importId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}
