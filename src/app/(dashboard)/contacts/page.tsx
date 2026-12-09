import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { contactListQuerySchema } from "@/lib/validations/audience";
import { listContacts } from "@/server/services/contacts";
import { listLists } from "@/server/services/lists";
import { listTags } from "@/server/services/tags";
import { ContactsTable } from "@/components/audience/contacts-table";

export const instant = false;

function ContactsTableSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="h-10 flex-1 animate-pulse rounded-md bg-slate-100" />
        <div className="h-10 w-32 animate-pulse rounded-md bg-slate-100" />
        <div className="h-10 w-24 animate-pulse rounded-md bg-slate-100" />
        <div className="ml-auto flex gap-2">
          <div className="h-10 w-20 animate-pulse rounded-md bg-slate-100" />
          <div className="h-10 w-28 animate-pulse rounded-md bg-slate-100" />
        </div>
      </div>
      <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

async function ContactsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const workspace = await requireWorkspace();
  const raw = await searchParams;
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") flat[key] = value;
    else if (Array.isArray(value) && typeof value[0] === "string") flat[key] = value[0];
  }
  const query = contactListQuerySchema.parse(flat);

  const [contactsData, lists, tags] = await Promise.all([
    listContacts(workspace.organizationId, query),
    listLists(workspace.organizationId),
    listTags(workspace.organizationId),
  ]);

  // Serialize dates for client component transfer
  const serializedData = {
    ...contactsData,
    items: contactsData.items.map((c) => ({
      ...c,
      birthday: c.birthday ? c.birthday.toISOString() : null,
      consentAt: c.consentAt ? c.consentAt.toISOString() : null,
      subscribedAt: c.subscribedAt ? c.subscribedAt.toISOString() : null,
      unsubscribedAt: c.unsubscribedAt ? c.unsubscribedAt.toISOString() : null,
      lastActivityAt: c.lastActivityAt ? c.lastActivityAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      tagAssignments: c.tagAssignments.map((ta) => ({
        tag: { id: ta.tag.id, name: ta.tag.name, color: ta.tag.color ?? "#16a34a" },
      })),
      listMemberships: c.listMemberships.map((lm) => ({
        list: { id: lm.list.id, name: lm.list.name },
      })),
    })),
  };

  const tagOptions = tags.map((t) => ({ id: t.id, name: t.name, color: t.color ?? "#16a34a" }));
  const listOptions = lists.map((l) => ({ id: l.id, name: l.name }));

  return (
    <ContactsTable
      initialData={serializedData}
      initialTags={tagOptions}
      initialLists={listOptions}
    />
  );
}

export default function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Contacts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your subscriber profiles, tags, and list memberships.
        </p>
      </div>
      <Suspense fallback={<ContactsTableSkeleton />}>
        <ContactsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
