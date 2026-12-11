import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireWorkspace } from "@/lib/auth/session";
import { getContact } from "@/server/services/contacts";
import { listLists } from "@/server/services/lists";
import { listTags } from "@/server/services/tags";
import { ContactProfile } from "@/components/audience/contact-profile";
import { Button } from "@/components/ui/button";

export const instant = false;

async function ContactProfileContent({ contactId }: { contactId: string }) {
  const workspace = await requireWorkspace();
  const contact = await getContact(workspace.organizationId, contactId).catch(() => null);
  if (!contact) notFound();

  const [tags, lists] = await Promise.all([
    listTags(workspace.organizationId),
    listLists(workspace.organizationId),
  ]);

  return (
    <ContactProfile
      contact={{
        id: contact.id,
        email: contact.email,
        firstName: contact.firstName,
        lastName: contact.lastName,
        phone: contact.phone,
        company: contact.company,
        address: contact.address,
        birthday: contact.birthday ? contact.birthday.toISOString().slice(0, 10) : null,
        source: contact.source,
        status: contact.status,
        consentStatus: contact.consentStatus,
        consentSource: contact.consentSource,
        consentAt: contact.consentAt ? contact.consentAt.toISOString().slice(0, 10) : null,
        suppressed: contact.suppressed,
        customFields: contact.customFields,
        createdAt: contact.createdAt.toISOString(),
        lastActivityAt: contact.lastActivityAt?.toISOString() ?? null,
        tagAssignments: contact.tagAssignments,
        listMemberships: contact.listMemberships,
        notes: contact.notes.map((note) => ({
          id: note.id,
          body: note.body,
          createdAt: note.createdAt.toISOString(),
        })),
        events: contact.events.map((event) => ({
          id: event.id,
          type: event.type,
          title: event.title,
          description: event.description,
          createdAt: event.createdAt.toISOString(),
          campaignId: event.campaignId,
        })),
        consentEvents: contact.consentEvents.map((event) => ({
          id: event.id,
          status: event.status,
          source: event.source,
          createdAt: event.createdAt.toISOString(),
        })),
      }}
      tags={tags.map((tag) => ({ id: tag.id, name: tag.name, color: tag.color }))}
      lists={lists.map((list) => ({ id: list.id, name: list.name }))}
    />
  );
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ contactId: string }>;
}) {
  const { contactId } = await params;
  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2 text-slate-500">
        <Link href="/contacts">
          <ArrowLeft className="h-4 w-4" />
          Back to contacts
        </Link>
      </Button>
      <Suspense fallback={<div className="text-sm text-slate-500">Loading contact…</div>}>
        <ContactProfileContent contactId={contactId} />
      </Suspense>
    </div>
  );
}
