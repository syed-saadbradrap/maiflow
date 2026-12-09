"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { IntegrationProviderId } from "@/lib/integrations/catalog";
import {
  connectIntegrationOAuthAction,
  disconnectIntegrationAction,
  saveIntegrationSettingsAction,
} from "@/server/actions/developer";

type IntegrationView = {
  catalog: {
    id: IntegrationProviderId;
    name: string;
    description: string;
    authType: string;
    docsPath: string;
    requiredEnv: string[];
    settingsFields: Array<{
      key: string;
      label: string;
      type: string;
      required?: boolean;
      help?: string;
    }>;
  };
  configured: boolean;
  missingEnv: string[];
  record: {
    id: string;
    status: string;
    externalAccountLabel: string | null;
    lastError: string | null;
    connectedAt: string | null;
    config: unknown;
  } | null;
};

export function IntegrationsPanel({
  initial,
  canManage,
}: {
  initial: IntegrationView[];
  canManage: boolean;
}) {
  const [items, setItems] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>(() => {
    const next: Record<string, Record<string, string>> = {};
    for (const item of initial) {
      const config =
        item.record?.config && typeof item.record.config === "object" && !Array.isArray(item.record.config)
          ? (item.record.config as Record<string, unknown>)
          : {};
      next[item.catalog.id] = Object.fromEntries(
        item.catalog.settingsFields.map((field) => [field.key, String(config[field.key] ?? "")]),
      );
    }
    return next;
  });

  const sorted = useMemo(() => items, [items]);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {sorted.map((item) => (
        <section key={item.catalog.id} className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{item.catalog.name}</h2>
              <p className="mt-1 text-sm text-slate-500">{item.catalog.description}</p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
              {item.record?.status ?? "disconnected"}
            </span>
          </div>

          {item.missingEnv.length ? (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Missing env: {item.missingEnv.join(", ")}. See docs{item.catalog.docsPath}.
            </div>
          ) : null}

          <div className="mt-4 space-y-3">
            {item.catalog.settingsFields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label>{field.label}</Label>
                <Input
                  type={field.type === "password" ? "password" : "text"}
                  disabled={!canManage}
                  value={drafts[item.catalog.id]?.[field.key] ?? ""}
                  onChange={(event) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [item.catalog.id]: {
                        ...prev[item.catalog.id],
                        [field.key]: event.target.value,
                      },
                    }))
                  }
                />
                {field.help ? <p className="text-xs text-slate-500">{field.help}</p> : null}
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!canManage || pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await saveIntegrationSettingsAction({
                    provider: item.catalog.id,
                    config: drafts[item.catalog.id] ?? {},
                  });
                  if (!result.ok) {
                    toast.error(result.message ?? "Could not save settings");
                    return;
                  }
                  toast.success("Settings saved");
                })
              }
            >
              Save settings
            </Button>
            {item.catalog.authType === "oauth" ? (
              <Button
                disabled={!canManage || pending || item.missingEnv.length > 0}
                onClick={() =>
                  startTransition(async () => {
                    const result = await connectIntegrationOAuthAction(item.catalog.id);
                    if (!result.ok) {
                      toast.error(result.message ?? "OAuth unavailable");
                      return;
                    }
                    if (result.authorizeUrl) {
                      window.location.href = result.authorizeUrl;
                    }
                  })
                }
              >
                Connect OAuth
              </Button>
            ) : null}
            {item.record && item.record.status !== "disconnected" ? (
              <Button
                variant="destructive"
                disabled={!canManage || pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await disconnectIntegrationAction(item.catalog.id);
                    if (!result.ok) {
                      toast.error(result.message ?? "Could not disconnect");
                      return;
                    }
                    setItems((prev) =>
                      prev.map((row) =>
                        row.catalog.id === item.catalog.id
                          ? {
                              ...row,
                              configured: false,
                              record: row.record
                                ? { ...row.record, status: "disconnected", connectedAt: null }
                                : null,
                            }
                          : row,
                      ),
                    );
                    toast.success("Disconnected");
                  })
                }
              >
                Disconnect
              </Button>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}
