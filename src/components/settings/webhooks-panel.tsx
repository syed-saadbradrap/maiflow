"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OUTBOUND_WEBHOOK_EVENTS } from "@/lib/webhooks/events";
import {
  createWebhookAction,
  deleteWebhookAction,
  updateWebhookAction,
} from "@/server/actions/developer";

type DeliveryRow = {
  id: string;
  eventType: string;
  status: string;
  attempts: number;
  responseCode: number | null;
  lastError: string | null;
  createdAt: string;
};

type WebhookRow = {
  id: string;
  name: string;
  url: string;
  events: unknown;
  status: string;
  failureCount: number;
  lastDeliveredAt: string | null;
  lastError: string | null;
  deliveries: DeliveryRow[];
};

export function WebhooksPanel({ initialWebhooks }: { initialWebhooks: WebhookRow[] }) {
  const [webhooks, setWebhooks] = useState(initialWebhooks);
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("Production webhook");
  const [url, setUrl] = useState("https://example.com/hooks/mailflow");
  const [events, setEvents] = useState<string[]>(["contact.created", "campaign.sent"]);
  const [secret, setSecret] = useState<string | null>(null);

  function toggleEvent(event: string) {
    setEvents((prev) =>
      prev.includes(event) ? prev.filter((item) => item !== event) : [...prev, event],
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Create webhook</h2>
        <p className="mt-1 text-sm text-slate-500">
          Deliveries are signed with <code>X-MailFlow-Signature</code> (`t=…,v1=…`).
        </p>
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>URL</Label>
              <Input value={url} onChange={(event) => setUrl(event.target.value)} />
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {OUTBOUND_WEBHOOK_EVENTS.map((event) => (
              <label key={event} className="flex items-center gap-2 text-sm text-slate-700">
                <Checkbox checked={events.includes(event)} onCheckedChange={() => toggleEvent(event)} />
                {event}
              </label>
            ))}
          </div>
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await createWebhookAction({ name, url, events });
                if (!result.ok) {
                  toast.error(result.message ?? "Could not create webhook");
                  return;
                }
                setSecret(result.secret);
                setWebhooks((prev) => [
                  {
                    id: result.webhook.id,
                    name: result.webhook.name,
                    url: result.webhook.url,
                    events: result.webhook.events,
                    status: result.webhook.status,
                    failureCount: 0,
                    lastDeliveredAt: null,
                    lastError: null,
                    deliveries: [],
                  },
                  ...prev,
                ]);
                toast.success("Webhook created");
              })
            }
          >
            Create webhook
          </Button>
          {secret ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
              <p className="font-medium text-emerald-900">Signing secret (copy once)</p>
              <code className="mt-2 block break-all text-emerald-950">{secret}</code>
            </div>
          ) : null}
        </div>
      </section>

      <section className="space-y-4">
        {webhooks.map((webhook) => (
          <div key={webhook.id} className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-slate-900">{webhook.name}</h3>
                <p className="text-sm text-slate-500">{webhook.url}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {webhook.status} · failures {webhook.failureCount}
                  {webhook.lastError ? ` · ${webhook.lastError}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const next = webhook.status === "active" ? "paused" : "active";
                      const result = await updateWebhookAction({
                        webhookId: webhook.id,
                        status: next,
                      });
                      if (!result.ok) {
                        toast.error(result.message ?? "Could not update");
                        return;
                      }
                      setWebhooks((prev) =>
                        prev.map((row) => (row.id === webhook.id ? { ...row, status: next } : row)),
                      );
                    })
                  }
                >
                  {webhook.status === "active" ? "Pause" : "Activate"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await deleteWebhookAction(webhook.id);
                      if (!result.ok) {
                        toast.error(result.message ?? "Could not delete");
                        return;
                      }
                      setWebhooks((prev) => prev.filter((row) => row.id !== webhook.id));
                    })
                  }
                >
                  Delete
                </Button>
              </div>
            </div>
            <div className="mt-4">
              <h4 className="text-sm font-medium text-slate-800">Recent deliveries</h4>
              {webhook.deliveries.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No deliveries yet.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {webhook.deliveries.map((delivery) => (
                    <li key={delivery.id}>
                      {delivery.eventType} · {delivery.status} · attempts {delivery.attempts}
                      {delivery.responseCode ? ` · HTTP ${delivery.responseCode}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
