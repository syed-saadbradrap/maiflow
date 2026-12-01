"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ALL_API_PERMISSIONS } from "@/lib/api/permissions";
import {
  createApiKeyAction,
  revokeApiKeyAction,
  rotateApiKeyAction,
} from "@/server/actions/developer";

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  permissions: unknown;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export function ApiKeysPanel({ initialKeys }: { initialKeys: KeyRow[] }) {
  const [keys, setKeys] = useState(initialKeys);
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("Default API key");
  const [permissions, setPermissions] = useState<string[]>([...ALL_API_PERMISSIONS]);
  const [revealed, setRevealed] = useState<string | null>(null);

  function togglePermission(permission: string) {
    setPermissions((prev) =>
      prev.includes(permission) ? prev.filter((item) => item !== permission) : [...prev, permission],
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Create API key</h2>
        <p className="mt-1 text-sm text-slate-500">
          Keys are hashed at rest. The raw secret is shown once on create/rotate.
        </p>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {ALL_API_PERMISSIONS.map((permission) => (
              <label key={permission} className="flex items-center gap-2 text-sm text-slate-700">
                <Checkbox
                  checked={permissions.includes(permission)}
                  onCheckedChange={() => togglePermission(permission)}
                />
                {permission}
              </label>
            ))}
          </div>
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await createApiKeyAction({ name, permissions });
                if (!result.ok) {
                  toast.error(result.message ?? "Could not create key");
                  return;
                }
                setRevealed(result.rawKey);
                setKeys((prev) => [
                  {
                    id: result.key.id,
                    name: result.key.name,
                    keyPrefix: result.key.keyPrefix,
                    permissions: result.key.permissions,
                    lastUsedAt: null,
                    expiresAt: result.key.expiresAt
                      ? new Date(result.key.expiresAt).toISOString()
                      : null,
                    revokedAt: null,
                    createdAt: new Date(result.key.createdAt).toISOString(),
                  },
                  ...prev,
                ]);
                toast.success("API key created");
              })
            }
          >
            Create key
          </Button>
          {revealed ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
              <p className="font-medium text-emerald-900">Copy this key now</p>
              <code className="mt-2 block break-all text-emerald-950">{revealed}</code>
            </div>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Keys</h2>
        <div className="mt-4 space-y-3">
          {keys.length === 0 ? (
            <p className="text-sm text-slate-500">No API keys yet.</p>
          ) : (
            keys.map((key) => (
              <div
                key={key.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {key.name}{" "}
                    <span className="text-xs font-normal text-slate-500">{key.keyPrefix}…</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {key.revokedAt ? "Revoked" : "Active"} · created{" "}
                    {new Date(key.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending || Boolean(key.revokedAt)}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await rotateApiKeyAction(key.id);
                        if (!result.ok) {
                          toast.error(result.message ?? "Could not rotate");
                          return;
                        }
                        setRevealed(result.rawKey);
                        setKeys((prev) =>
                          prev.map((row) =>
                            row.id === key.id
                              ? { ...row, keyPrefix: result.key.keyPrefix, lastUsedAt: null }
                              : row,
                          ),
                        );
                        toast.success("Key rotated");
                      })
                    }
                  >
                    Rotate
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={pending || Boolean(key.revokedAt)}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await revokeApiKeyAction(key.id);
                        if (!result.ok) {
                          toast.error(result.message ?? "Could not revoke");
                          return;
                        }
                        setKeys((prev) =>
                          prev.map((row) =>
                            row.id === key.id ? { ...row, revokedAt: new Date().toISOString() } : row,
                          ),
                        );
                        toast.success("Key revoked");
                      })
                    }
                  >
                    Revoke
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
