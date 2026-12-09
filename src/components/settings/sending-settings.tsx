"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { PlugZap, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  deleteProviderAction,
  testProviderAction,
  updateSendingSettingsAction,
  upsertProviderAction,
} from "@/server/actions/campaigns";

type ProviderRow = {
  id: string;
  name: string;
  type: string;
  isDefault: boolean;
  isActive: boolean;
  rateLimitPerSecond: number;
  dailyLimit: number | null;
  lastTestedAt: string | null;
  lastError: string | null;
};

type SettingsRow = {
  fromName: string;
  fromEmail: string;
  replyToEmail: string;
  companyName: string;
  mailingAddress: string;
  timezone: string;
  campaignBatchSize: number;
  campaignRatePerSecond: number;
  campaignWorkerConcurrency: number;
};

export function SendingSettings({
  initialSettings,
  initialProviders,
  canWrite,
}: {
  initialSettings: SettingsRow;
  initialProviders: ProviderRow[];
  canWrite: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [settings, setSettings] = useState(initialSettings);
  const [providers, setProviders] = useState(initialProviders);

  const [providerName, setProviderName] = useState("SMTP");
  const [providerType, setProviderType] = useState<"smtp" | "ses">("smtp");
  const [isDefault, setIsDefault] = useState(false);
  const [rateLimitPerSecond, setRateLimitPerSecond] = useState(10);
  const [dailyLimit, setDailyLimit] = useState("");

  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [smtpEncryption, setSmtpEncryption] = useState<"none" | "tls" | "ssl">("tls");

  const [sesRegion, setSesRegion] = useState("us-east-1");
  const [sesAccessKeyId, setSesAccessKeyId] = useState("");
  const [sesSecretAccessKey, setSesSecretAccessKey] = useState("");
  const [sesConfigurationSet, setSesConfigurationSet] = useState("");

  function saveSettings() {
    startTransition(async () => {
      const result = await updateSendingSettingsAction({
        fromName: settings.fromName || null,
        fromEmail: settings.fromEmail || null,
        replyToEmail: settings.replyToEmail || null,
        companyName: settings.companyName || null,
        mailingAddress: settings.mailingAddress || null,
        timezone: settings.timezone || "UTC",
        campaignBatchSize: settings.campaignBatchSize,
        campaignRatePerSecond: settings.campaignRatePerSecond,
        campaignWorkerConcurrency: settings.campaignWorkerConcurrency,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Could not save settings");
        return;
      }
      toast.success("Sending settings saved");
    });
  }

  function createProvider() {
    startTransition(async () => {
      const secrets =
        providerType === "smtp"
          ? {
              host: smtpHost,
              port: Number(smtpPort),
              username: smtpUser || undefined,
              password: smtpPassword || undefined,
              encryption: smtpEncryption,
            }
          : {
              region: sesRegion,
              accessKeyId: sesAccessKeyId,
              secretAccessKey: sesSecretAccessKey,
              configurationSetName: sesConfigurationSet || undefined,
            };

      const result = await upsertProviderAction({
        name: providerName,
        type: providerType,
        isDefault,
        isActive: true,
        rateLimitPerSecond,
        dailyLimit: dailyLimit ? Number(dailyLimit) : null,
        config: {},
        secrets,
      });

      if (!result.ok) {
        toast.error(result.message ?? "Could not save provider");
        return;
      }

      setProviders((prev) => {
        const next = prev.filter((p) => p.id !== result.data.id);
        return [
          ...next,
          {
            id: result.data.id,
            name: result.data.name,
            type: result.data.type,
            isDefault: result.data.isDefault,
            isActive: result.data.isActive,
            rateLimitPerSecond: result.data.rateLimitPerSecond,
            dailyLimit: result.data.dailyLimit,
            lastTestedAt: result.data.lastTestedAt
              ? new Date(result.data.lastTestedAt).toISOString()
              : null,
            lastError: result.data.lastError,
          },
        ];
      });
      toast.success("Provider saved");
    });
  }

  function testProvider(id: string) {
    startTransition(async () => {
      const result = await testProviderAction(id);
      if (!result.ok) {
        toast.error(result.message ?? "Provider test failed");
        return;
      }
      if (result.data.ok) {
        toast.success(result.data.message || "Provider connection ok");
      } else {
        toast.error(result.data.message || "Provider test failed");
      }
    });
  }

  function removeProvider(id: string) {
    if (!window.confirm("Delete this email provider?")) return;
    startTransition(async () => {
      const result = await deleteProviderAction(id);
      if (!result.ok) {
        toast.error(result.message ?? "Could not delete provider");
        return;
      }
      setProviders((prev) => prev.filter((p) => p.id !== id));
      toast.success("Provider deleted");
    });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Sender &amp; compliance</h2>
          <p className="mt-1 text-sm text-slate-500">
            Marketing emails require a physical mailing address in the footer.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Default from name"
            value={settings.fromName}
            onChange={(value) => setSettings((s) => ({ ...s, fromName: value }))}
          />
          <Field
            label="Default from email"
            value={settings.fromEmail}
            onChange={(value) => setSettings((s) => ({ ...s, fromEmail: value }))}
          />
          <Field
            label="Default reply-to"
            value={settings.replyToEmail}
            onChange={(value) => setSettings((s) => ({ ...s, replyToEmail: value }))}
          />
          <Field
            label="Company name"
            value={settings.companyName}
            onChange={(value) => setSettings((s) => ({ ...s, companyName: value }))}
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Mailing address</Label>
            <Input
              value={settings.mailingAddress}
              onChange={(e) => setSettings((s) => ({ ...s, mailingAddress: e.target.value }))}
              placeholder="123 Market St, Suite 100, San Francisco, CA 94103"
            />
          </div>
          <Field
            label="Timezone"
            value={settings.timezone}
            onChange={(value) => setSettings((s) => ({ ...s, timezone: value }))}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField
            label="Batch size"
            value={settings.campaignBatchSize}
            onChange={(value) => setSettings((s) => ({ ...s, campaignBatchSize: value }))}
          />
          <NumberField
            label="Rate / second"
            value={settings.campaignRatePerSecond}
            onChange={(value) => setSettings((s) => ({ ...s, campaignRatePerSecond: value }))}
          />
          <NumberField
            label="Worker concurrency"
            value={settings.campaignWorkerConcurrency}
            onChange={(value) =>
              setSettings((s) => ({ ...s, campaignWorkerConcurrency: value }))
            }
          />
        </div>
        <Button disabled={!canWrite || pending} onClick={saveSettings}>
          Save settings
        </Button>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Email providers</h2>
          <p className="mt-1 text-sm text-slate-500">
            Secrets are encrypted server-side. Live SES/SMTP sending is blocked unless
            ENABLE_EMAIL_SENDING=true.
          </p>
        </div>

        <div className="space-y-3">
          {providers.map((provider) => (
            <div
              key={provider.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {provider.name}{" "}
                  <span className="text-slate-400">({provider.type})</span>
                  {provider.isDefault ? (
                    <span className="ml-2 text-xs text-emerald-700">default</span>
                  ) : null}
                </p>
                <p className="text-xs text-slate-500">
                  Rate {provider.rateLimitPerSecond}/s
                  {provider.dailyLimit ? ` · daily ${provider.dailyLimit}` : ""}
                  {provider.lastError ? ` · ${provider.lastError}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canWrite || pending}
                  onClick={() => testProvider(provider.id)}
                >
                  <PlugZap className="mr-2 h-3.5 w-3.5" />
                  Test
                </Button>
                {provider.type !== "development" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canWrite || pending}
                    onClick={() => removeProvider(provider.id)}
                  >
                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-4 rounded-lg border border-dashed border-slate-200 p-4">
          <h3 className="text-sm font-medium text-slate-900">Add SMTP / SES provider</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" value={providerName} onChange={setProviderName} />
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={providerType}
                onValueChange={(value) => setProviderType(value as "smtp" | "ses")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="smtp">SMTP</SelectItem>
                  <SelectItem value="ses">Amazon SES</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <NumberField
              label="Rate limit / second"
              value={rateLimitPerSecond}
              onChange={setRateLimitPerSecond}
            />
            <Field
              label="Daily limit (optional)"
              value={dailyLimit}
              onChange={setDailyLimit}
            />
          </div>

          {providerType === "smtp" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Host" value={smtpHost} onChange={setSmtpHost} />
              <Field label="Port" value={smtpPort} onChange={setSmtpPort} />
              <Field label="Username" value={smtpUser} onChange={setSmtpUser} />
              <Field
                label="Password"
                value={smtpPassword}
                onChange={setSmtpPassword}
                type="password"
              />
              <div className="space-y-1.5">
                <Label>Encryption</Label>
                <Select
                  value={smtpEncryption}
                  onValueChange={(value) =>
                    setSmtpEncryption(value as "none" | "tls" | "ssl")
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tls">TLS</SelectItem>
                    <SelectItem value="ssl">SSL</SelectItem>
                    <SelectItem value="none">None</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Region" value={sesRegion} onChange={setSesRegion} />
              <Field
                label="Configuration set (optional)"
                value={sesConfigurationSet}
                onChange={setSesConfigurationSet}
              />
              <Field
                label="Access key ID"
                value={sesAccessKeyId}
                onChange={setSesAccessKeyId}
              />
              <Field
                label="Secret access key"
                value={sesSecretAccessKey}
                onChange={setSesSecretAccessKey}
                type="password"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={isDefault} onCheckedChange={(v) => setIsDefault(v === true)} />
            Set as default provider
          </label>

          <Button disabled={!canWrite || pending} onClick={createProvider}>
            Save provider
          </Button>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        <h2 className="text-sm font-semibold text-slate-900">Provider setup notes</h2>
        <div>
          <p className="font-medium text-slate-800">Amazon SES</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Verify your domain (or individual sender email) in the SES console.</li>
            <li>Leave the SES sandbox or request production access before bulk sending.</li>
            <li>Create an IAM user with ses:SendEmail / ses:SendBulkEmail permissions.</li>
            <li>Store region + access keys here; never expose them to the browser bundle.</li>
            <li>Set ENABLE_EMAIL_SENDING=true only after credentials are verified.</li>
          </ul>
        </div>
        <div>
          <p className="font-medium text-slate-800">SMTP</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Enter host, port, username, password, and encryption (TLS recommended).</li>
            <li>Use Mailpit locally (localhost:1025) without live credentials for smoke tests.</li>
            <li>Use Test to validate connectivity; live campaign sends still require the flag.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
