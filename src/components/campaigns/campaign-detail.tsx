"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarClock,
  Copy,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
} from "lucide-react";
import { toast } from "sonner";

import { CampaignStatusBadge } from "@/components/campaigns/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { sanitizePreviewHtml } from "@/lib/security/html-sanitize";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { zonedLocalToUtc } from "@/lib/utils/zoned-datetime";
import {
  cancelCampaignAction,
  cancelScheduleAction,
  confirmSendCampaignAction,
  duplicateCampaignAction,
  getCampaignProgressAction,
  pauseCampaignAction,
  resumeCampaignAction,
  retryFailedCampaignAction,
  scheduleCampaignAction,
} from "@/server/actions/campaigns";

type RecipientRow = {
  id: string;
  email: string;
  status: string;
  skipReason: string | null;
  attempts: number;
  lastError: string | null;
  sentAt: string | null;
  openedAt: string | null;
  openCount: number;
  clickedAt: string | null;
  clickCount: number;
};

type ProgressSnapshot = {
  campaignId: string;
  status: string;
  recipientCount: number;
  processedCount: number;
  remaining: number;
  emailsSent: number;
  emailsFailed: number;
  skippedCount: number;
  uniqueOpens?: number;
  uniqueClicks?: number;
  emailsOpened?: number;
  emailsClicked?: number;
  uniqueOpenRate?: number;
  uniqueClickRate?: number;
  progress: number;
  sendingSpeedPerSecond: number;
  sendStartedAt: string | Date | null;
  sendCompletedAt: string | Date | null;
};

type CampaignDetailProps = {
  campaign: {
    id: string;
    name: string;
    subject: string | null;
    previewText: string | null;
    fromName: string | null;
    fromEmail: string | null;
    replyToEmail: string | null;
    status: string;
    htmlContent: string | null;
    timezone: string;
    scheduledAt: string | null;
    recipientCount: number;
    processedCount: number;
    emailsSent: number;
    emailsFailed: number;
    skippedCount: number;
    createdAt: string;
    providerConfig: { id: string; name: string; type: string } | null;
    recipients: RecipientRow[];
  };
  providers: Array<{ id: string; name: string; type: string }>;
  mailingAddressConfigured: boolean;
  initialProgress: ProgressSnapshot;
};

export function CampaignDetail({
  campaign,
  providers,
  mailingAddressConfigured,
  initialProgress,
}: CampaignDetailProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState(initialProgress);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [confirmationText, setConfirmationText] = useState("");
  const [providerConfigId, setProviderConfigId] = useState(
    campaign.providerConfig?.id ?? providers[0]?.id ?? "",
  );
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [timezone, setTimezone] = useState(campaign.timezone);
  const [recipientFilter, setRecipientFilter] = useState<
    "all" | "opened" | "clicked" | "not_opened"
  >("all");

  const editable = ["draft", "scheduled", "paused", "failed"].includes(campaign.status);
  const canControl = ["queued", "sending", "paused", "scheduled"].includes(campaign.status);
  const isActive = ["queued", "sending"].includes(progress.status);
  const trackEngagement = ["sent", "sending", "paused"].includes(progress.status);

  const filteredRecipients = campaign.recipients.filter((recipient) => {
    if (recipientFilter === "opened") return Boolean(recipient.openedAt);
    if (recipientFilter === "clicked") return Boolean(recipient.clickedAt);
    if (recipientFilter === "not_opened") {
      return recipient.status === "sent" && !recipient.openedAt;
    }
    return true;
  });

  useEffect(() => {
    if (!isActive && !trackEngagement) return;
    const intervalMs = isActive ? 2000 : 10000;
    const timer = window.setInterval(() => {
      void (async () => {
        const result = await getCampaignProgressAction(campaign.id);
        if (result.ok) {
          setProgress(result.data);
          if (["sent", "cancelled", "failed", "paused"].includes(result.data.status)) {
            router.refresh();
          }
        }
      })();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [campaign.id, isActive, trackEngagement, router]);

  function run(action: () => Promise<{ ok: boolean; message?: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.message ?? "Action failed");
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  function confirmSend() {
    if (confirmationText !== "SEND") {
      toast.error('Type SEND to confirm');
      return;
    }
    startTransition(async () => {
      const result = await confirmSendCampaignAction(campaign.id, {
        confirmationText: "SEND",
        providerConfigId: providerConfigId || null,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Could not queue campaign");
        return;
      }
      toast.success("Campaign queued for sending");
      setConfirmOpen(false);
      setConfirmationText("");
      router.refresh();
    });
  }

  function schedule() {
    if (!scheduledLocal) {
      toast.error("Choose a schedule date/time");
      return;
    }
    let scheduledAt: string;
    try {
      scheduledAt = zonedLocalToUtc(scheduledLocal, timezone).toISOString();
    } catch {
      toast.error("Invalid schedule date/time or timezone");
      return;
    }
    startTransition(async () => {
      const result = await scheduleCampaignAction(campaign.id, {
        scheduledAt,
        timezone,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Could not schedule campaign");
        return;
      }
      toast.success("Campaign scheduled");
      setScheduleOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {campaign.name}
            </h1>
            <CampaignStatusBadge status={progress.status} />
          </div>
          <p className="text-sm text-slate-500">
            {campaign.subject || "No subject"} · {campaign.fromName} &lt;{campaign.fromEmail}&gt;
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable ? (
            <>
              <Button variant="outline" asChild>
                <Link href={`/campaigns/${campaign.id}/edit`}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/campaigns/${campaign.id}/design`}>Design email</Link>
              </Button>
            </>
          ) : null}
          <Button variant="outline" asChild>
            <Link href={`/campaigns/${campaign.id}/report`}>Analytics report</Link>
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(async () => {
                const result = await duplicateCampaignAction(campaign.id);
                if (result.ok) router.push(`/campaigns/${result.data.id}/edit`);
                return result;
              }, "Campaign duplicated")
            }
          >
            <Copy className="mr-2 h-4 w-4" />
            Duplicate
          </Button>
          {editable ? (
            <>
              <Button variant="outline" disabled={pending} onClick={() => setScheduleOpen(true)}>
                <CalendarClock className="mr-2 h-4 w-4" />
                Schedule
              </Button>
              <Button disabled={pending || !mailingAddressConfigured} onClick={() => setConfirmOpen(true)}>
                <Send className="mr-2 h-4 w-4" />
                Send now
              </Button>
            </>
          ) : null}
          {progress.status === "scheduled" ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => cancelScheduleAction(campaign.id), "Schedule cancelled")}
            >
              Cancel schedule
            </Button>
          ) : null}
          {progress.status === "paused" ||
          (progress.status === "sending" &&
            progress.emailsSent === 0 &&
            progress.processedCount === 0) ? (
            <Button
              disabled={pending}
              onClick={() => run(() => resumeCampaignAction(campaign.id), "Campaign resumed")}
            >
              <Play className="mr-2 h-4 w-4" />
              {progress.status === "sending" ? "Retry send" : "Resume"}
            </Button>
          ) : null}
          {["queued", "sending"].includes(progress.status) ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => pauseCampaignAction(campaign.id), "Campaign paused")}
            >
              <Pause className="mr-2 h-4 w-4" />
              Pause
            </Button>
          ) : null}
          {progress.emailsFailed > 0 &&
          ["sent", "failed", "paused"].includes(progress.status) ? (
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await retryFailedCampaignAction(campaign.id);
                  if (!result.ok) {
                    toast.error(result.message ?? "Could not retry failed emails");
                    return;
                  }
                  toast.success(`Retrying ${progress.emailsFailed} failed emails`);
                  const next = await getCampaignProgressAction(campaign.id);
                  if (next.ok) setProgress(next.data);
                  router.refresh();
                })
              }
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Retry failed ({formatNumber(progress.emailsFailed)})
            </Button>
          ) : null}
          {canControl ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                if (!window.confirm("Cancel this campaign?")) return;
                run(() => cancelCampaignAction(campaign.id), "Campaign cancelled");
              }}
            >
              <Ban className="mr-2 h-4 w-4" />
              Cancel
            </Button>
          ) : null}
        </div>
      </div>

      {!mailingAddressConfigured ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Add a physical mailing address in{" "}
          <Link href="/settings" className="font-medium underline">
            Settings
          </Link>{" "}
          before sending marketing campaigns.
        </div>
      ) : null}

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Sending progress</h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await getCampaignProgressAction(campaign.id);
                if (result.ok) setProgress(result.data);
                router.refresh();
              })
            }
          >
            <RefreshCw className="mr-2 h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
        <Progress value={progress.progress} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total recipients" value={formatNumber(progress.recipientCount)} />
          <Stat label="Processed" value={formatNumber(progress.processedCount)} />
          <Stat label="Remaining" value={formatNumber(progress.remaining)} />
          <Stat label="Progress" value={`${progress.progress}%`} />
          <Stat label="Sent" value={formatNumber(progress.emailsSent)} />
          <Stat label="Failed" value={formatNumber(progress.emailsFailed)} />
          <Stat label="Skipped" value={formatNumber(progress.skippedCount)} />
          <Stat
            label="Sending speed"
            value={`${progress.sendingSpeedPerSecond.toFixed(2)} / sec`}
          />
          <Stat label="People who opened" value={formatNumber(progress.uniqueOpens ?? 0)} />
          <Stat label="People who clicked" value={formatNumber(progress.uniqueClicks ?? 0)} />
          <Stat label="% who opened" value={`${(progress.uniqueOpenRate ?? 0).toFixed(1)}%`} />
          <Stat label="% who clicked" value={`${(progress.uniqueClickRate ?? 0).toFixed(1)}%`} />
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-slate-500">
          <span>Started {formatDateTime(progress.sendStartedAt)}</span>
          <span>Completed {formatDateTime(progress.sendCompletedAt)}</span>
          <span>Scheduled {formatDateTime(campaign.scheduledAt)}</span>
          <span>Timezone {campaign.timezone}</span>
          <span>
            Provider{" "}
            {campaign.providerConfig
              ? `${campaign.providerConfig.name} (${campaign.providerConfig.type})`
              : "Default"}
          </span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Campaign summary</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Preview text" value={campaign.previewText || "—"} />
            <Row label="Reply-to" value={campaign.replyToEmail || "—"} />
            <Row label="Created" value={formatDateTime(campaign.createdAt)} />
          </dl>
          <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
              HTML preview
            </p>
            <div
              className="prose prose-sm max-w-none text-slate-700"
              dangerouslySetInnerHTML={{
                __html: sanitizePreviewHtml(campaign.htmlContent) || "<p>No content</p>",
              }}
            />
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Recent recipients</h2>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["all", "All"],
                  ["opened", "Opened"],
                  ["clicked", "Clicked"],
                  ["not_opened", "Not opened"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant={recipientFilter === key ? "default" : "outline"}
                  onClick={() => setRecipientFilter(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {campaign.recipients.length === 0 ? (
            <p className="text-sm text-slate-500">No recipient jobs yet.</p>
          ) : filteredRecipients.length === 0 ? (
            <p className="text-sm text-slate-500">No recipients match this filter.</p>
          ) : (
            <div className="space-y-2">
              {filteredRecipients.map((recipient) => (
                <div
                  key={recipient.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{recipient.email}</p>
                    <p className="text-xs text-slate-500">
                      {recipient.skipReason ||
                        recipient.lastError ||
                        (recipient.openedAt
                          ? `Opened ${formatDateTime(recipient.openedAt)}${
                              recipient.openCount > 1 ? ` · ${recipient.openCount}×` : ""
                            }`
                          : null) ||
                        (recipient.clickedAt
                          ? `Clicked ${formatDateTime(recipient.clickedAt)}`
                          : null) ||
                        formatDateTime(recipient.sentAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {recipient.openedAt ? (
                      <Badge variant="secondary">Opened</Badge>
                    ) : null}
                    {recipient.clickedAt ? (
                      <Badge variant="secondary">Clicked</Badge>
                    ) : null}
                    <Badge variant="outline">{recipient.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm send</DialogTitle>
            <DialogDescription id="confirm-send-hint">
              This queues background jobs. Unsubscribed, suppressed, bounced, complained, and
              invalid contacts are excluded. Type <strong>SEND</strong> to confirm.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="confirm-provider">Provider</Label>
              {providers.length === 0 ? (
                <>
                  <Select disabled>
                    <SelectTrigger id="confirm-provider" aria-label="Email provider">
                      <SelectValue placeholder="No providers configured" />
                    </SelectTrigger>
                  </Select>
                  <p className="text-xs text-amber-700">
                    Add an email provider in Settings before sending.
                  </p>
                </>
              ) : (
                <Select value={providerConfigId} onValueChange={setProviderConfigId}>
                  <SelectTrigger id="confirm-provider" aria-label="Email provider">
                    <SelectValue placeholder="Select provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((provider) => (
                      <SelectItem key={provider.id} value={provider.id}>
                        {provider.name} ({provider.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-send">Confirmation</Label>
              <Input
                id="confirm-send"
                value={confirmationText}
                onChange={(e) => setConfirmationText(e.target.value)}
                placeholder="SEND"
                aria-describedby="confirm-send-hint"
                autoComplete="off"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button disabled={pending} onClick={confirmSend}>
              Queue campaign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule campaign</DialogTitle>
            <DialogDescription>
              Requires Redis + `npm run worker` for delayed dispatch. Timezone is stored with the
              campaign for display and planning.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="schedule-at">Send at</Label>
              <Input
                id="schedule-at"
                type="datetime-local"
                value={scheduledLocal}
                onChange={(e) => setScheduledLocal(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-timezone">Timezone</Label>
              <Select value={timezone} onValueChange={setTimezone}>
                <SelectTrigger id="schedule-timezone" aria-label="Campaign timezone">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    "UTC",
                    "America/New_York",
                    "America/Chicago",
                    "America/Los_Angeles",
                    "Europe/London",
                    "Asia/Karachi",
                  ].map((tz) => (
                    <SelectItem key={tz} value={tz}>
                      {tz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              Cancel
            </Button>
            <Button disabled={pending} onClick={schedule}>
              Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-900">{value}</dd>
    </div>
  );
}
