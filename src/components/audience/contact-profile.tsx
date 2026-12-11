"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/audience/status-badge";
import {
  ContactFormFields,
  EMPTY_CONTACT_FORM,
  parseCustomFields,
  serializeCustomFields,
  type ContactFormState,
} from "@/components/audience/contact-form-fields";
import { addContactNoteAction, updateContactAction } from "@/server/actions/audience";

type ProfileContact = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  company: string | null;
  address: string | null;
  birthday: string | null;
  source: string | null;
  status: string;
  consentStatus: string;
  consentSource: string | null;
  consentAt: string | null;
  suppressed: boolean;
  customFields: unknown;
  createdAt: string;
  lastActivityAt: string | null;
  tagAssignments: Array<{ tag: { id: string; name: string; color: string } }>;
  listMemberships: Array<{ list: { id: string; name: string } }>;
  notes: Array<{ id: string; body: string; createdAt: string }>;
  events: Array<{
    id: string;
    type: string;
    title: string;
    description: string | null;
    createdAt: string;
    campaignId: string | null;
  }>;
  consentEvents: Array<{ id: string; status: string; source: string | null; createdAt: string }>;
};

export function ContactProfile({
  contact,
  tags,
  lists,
}: {
  contact: ProfileContact;
  tags: Array<{ id: string; name: string; color: string }>;
  lists: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<ContactFormState>({
    ...EMPTY_CONTACT_FORM,
    email: contact.email,
    firstName: contact.firstName ?? "",
    lastName: contact.lastName ?? "",
    phone: contact.phone ?? "",
    company: contact.company ?? "",
    address: contact.address ?? "",
    birthday: contact.birthday ?? "",
    source: contact.source ?? "",
    status: contact.status,
    consentStatus: contact.consentStatus,
    consentSource: contact.consentSource ?? "",
    consentAt: contact.consentAt ?? "",
    customFieldsRaw: serializeCustomFields(
      (contact.customFields && typeof contact.customFields === "object"
        ? (contact.customFields as Record<string, unknown>)
        : {}) as Record<string, unknown>,
    ),
    tagIds: contact.tagAssignments.map((item) => item.tag.id),
    listIds: contact.listMemberships.map((item) => item.list.id),
  });

  const opens = contact.events.filter((e) => e.type === "opened").length;
  const clicks = contact.events.filter((e) => e.type === "clicked").length;
  const unsubscribes = contact.events.filter((e) => e.type === "unsubscribed").length;

  async function saveNote() {
    const result = await addContactNoteAction(contact.id, { body: note });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success("Note added");
    setNote("");
    router.refresh();
  }

  async function saveContact() {
    const result = await updateContactAction(contact.id, {
      email: form.email,
      firstName: form.firstName || null,
      lastName: form.lastName || null,
      phone: form.phone || null,
      company: form.company || null,
      address: form.address || null,
      birthday: form.birthday || null,
      source: form.source || null,
      status: form.status,
      consentStatus: form.consentStatus,
      consentSource: form.consentSource || null,
      consentAt: form.consentAt || null,
      customFields: parseCustomFields(form.customFieldsRaw),
      tagIds: form.tagIds,
      listIds: form.listIds,
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success("Contact updated");
    setEditOpen(false);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {contact.firstName || contact.lastName
              ? `${contact.firstName ?? ""} ${contact.lastName ?? ""}`.trim()
              : contact.email}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{contact.email}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge value={contact.status} />
            <StatusBadge value={contact.consentStatus} />
            {contact.suppressed ? <StatusBadge value="suppressed" /> : null}
          </div>
        </div>
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogTrigger asChild>
            <Button>Edit contact</Button>
          </DialogTrigger>
          <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
            <DialogHeader className="shrink-0 border-b border-slate-100 px-6 py-4">
              <DialogTitle>Edit contact</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <ContactFormFields
                value={form}
                onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
                tags={tags}
                lists={lists}
                emailReadonly
              />
            </div>
            <DialogFooter className="shrink-0 border-t border-slate-100 px-6 py-4">
              <Button onClick={saveContact}>Save changes</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Opens</CardDescription>
            <CardTitle>{opens}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Clicks</CardDescription>
            <CardTitle>{clicks}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Unsubscribes</CardDescription>
            <CardTitle>{unsubscribes}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Created</CardDescription>
            <CardTitle className="text-base">{new Date(contact.createdAt).toLocaleDateString()}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="consent">Consent</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Contact information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-slate-600">
              <p>Phone: {contact.phone || "—"}</p>
              <p>Company: {contact.company || "—"}</p>
              <p>Address: {contact.address || "—"}</p>
              <p>Birthday: {contact.birthday || "—"}</p>
              <p>Source: {contact.source || "—"}</p>
              <p>Last activity: {contact.lastActivityAt ? new Date(contact.lastActivityAt).toLocaleString() : "—"}</p>
              <div>
                <p className="mb-1 font-medium text-slate-800">Custom fields</p>
                <pre className="rounded-md bg-slate-50 p-3 text-xs">
                  {serializeCustomFields(
                    (contact.customFields && typeof contact.customFields === "object"
                      ? (contact.customFields as Record<string, unknown>)
                      : {}) as Record<string, unknown>,
                  ) || "None"}
                </pre>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Lists & tags</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="mb-2 font-medium text-slate-800">Lists</p>
                <div className="flex flex-wrap gap-2">
                  {contact.listMemberships.length
                    ? contact.listMemberships.map((item) => (
                        <span key={item.list.id} className="rounded-full bg-slate-100 px-2 py-1 text-xs">
                          {item.list.name}
                        </span>
                      ))
                    : "—"}
                </div>
              </div>
              <div>
                <p className="mb-2 font-medium text-slate-800">Tags</p>
                <div className="flex flex-wrap gap-2">
                  {contact.tagAssignments.length
                    ? contact.tagAssignments.map((item) => (
                        <span
                          key={item.tag.id}
                          className="rounded-full px-2 py-1 text-xs"
                          style={{ backgroundColor: `${item.tag.color}22`, color: item.tag.color }}
                        >
                          {item.tag.name}
                        </span>
                      ))
                    : "—"}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="timeline">
          <Card>
            <CardHeader>
              <CardTitle>Activity timeline</CardTitle>
              <CardDescription>Campaign activity, imports, and profile changes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {contact.events.length === 0 ? (
                <p className="text-sm text-slate-500">No activity yet.</p>
              ) : (
                contact.events.map((event) => (
                  <div key={event.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium text-slate-900">{event.title}</p>
                      <StatusBadge value={event.type} />
                    </div>
                    {event.description ? (
                      <p className="mt-1 text-sm text-slate-600">{event.description}</p>
                    ) : null}
                    {event.campaignId ? (
                      <p className="mt-1 text-xs text-slate-500">
                        <a href={`/campaigns/${event.campaignId}`} className="hover:underline">
                          View campaign
                        </a>
                      </p>
                    ) : null}
                    <p className="mt-2 text-xs text-slate-400">
                      {new Date(event.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="consent">
          <Card>
            <CardHeader>
              <CardTitle>Consent history</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {contact.consentEvents.map((event) => (
                <div key={event.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <StatusBadge value={event.status} />
                    <p className="mt-1 text-sm text-slate-500">Source: {event.source || "—"}</p>
                  </div>
                  <p className="text-xs text-slate-400">{new Date(event.createdAt).toLocaleString()}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notes">
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" />
                <Button onClick={saveNote} disabled={!note.trim()}>
                  Add note
                </Button>
              </div>
              {contact.notes.map((item) => (
                <div key={item.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="text-slate-700">{item.body}</p>
                  <p className="mt-2 text-xs text-slate-400">{new Date(item.createdAt).toLocaleString()}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
