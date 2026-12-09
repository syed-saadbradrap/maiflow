"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CampaignStatusBadge } from "@/components/campaigns/status-badge";
import { formatDate, formatDateTime, formatNumber } from "@/lib/utils/format";
import {
  deleteCampaignAction,
  duplicateCampaignAction,
} from "@/server/actions/campaigns";

export type CampaignListItem = {
  id: string;
  name: string;
  subject: string | null;
  status: string;
  recipientCount: number;
  emailsSent: number;
  createdAt: string;
  scheduledAt: string | null;
  audienceLabel: string;
};

export function CampaignsTable({ campaigns }: { campaigns: CampaignListItem[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(campaigns);
  const [pending, startTransition] = useTransition();

  function duplicate(id: string) {
    startTransition(async () => {
      const result = await duplicateCampaignAction(id);
      if (!result.ok) {
        toast.error(result.message ?? "Could not duplicate campaign");
        return;
      }
      toast.success("Campaign duplicated");
      router.push(`/campaigns/${result.data.id}/edit`);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (!window.confirm("Delete this campaign? This cannot be undone.")) return;
    startTransition(async () => {
      const result = await deleteCampaignAction(id);
      if (!result.ok) {
        toast.error(result.message ?? "Could not delete campaign");
        return;
      }
      setRows((prev) => prev.filter((row) => row.id !== id));
      toast.success("Campaign deleted");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {formatNumber(rows.length)} campaign{rows.length === 1 ? "" : "s"}
        </p>
        <Button asChild>
          <Link href="/campaigns/new">
            <Plus className="mr-2 h-4 w-4" />
            New campaign
          </Link>
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
          <h2 className="text-lg font-medium text-slate-900">No campaigns yet</h2>
          <p className="mt-2 text-sm text-slate-500">
            Create a draft, pick an audience, and send with the development provider first.
          </p>
          <Button asChild className="mt-6">
            <Link href="/campaigns/new">Create campaign</Link>
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Audience</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Recipients</th>
                  <th className="px-4 py-3 font-medium">Sent</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium">Scheduled</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {rows.map((campaign) => (
                  <tr key={campaign.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/campaigns/${campaign.id}`}
                        className="font-medium text-slate-900 hover:text-emerald-700"
                      >
                        {campaign.name}
                      </Link>
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-3 text-slate-600">
                      {campaign.subject || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{campaign.audienceLabel}</td>
                    <td className="px-4 py-3">
                      <CampaignStatusBadge status={campaign.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatNumber(campaign.recipientCount)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatNumber(campaign.emailsSent)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDate(campaign.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDateTime(campaign.scheduledAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={pending}
                            aria-label={`Actions for ${campaign.name}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link href={`/campaigns/${campaign.id}`}>View</Link>
                          </DropdownMenuItem>
                          {["draft", "scheduled", "paused", "failed"].includes(campaign.status) ? (
                            <DropdownMenuItem asChild>
                              <Link href={`/campaigns/${campaign.id}/edit`}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit
                              </Link>
                            </DropdownMenuItem>
                          ) : null}
                          <DropdownMenuItem onClick={() => duplicate(campaign.id)}>
                            <Copy className="mr-2 h-4 w-4" />
                            Duplicate
                          </DropdownMenuItem>
                          {!["queued", "sending"].includes(campaign.status) ? (
                            <DropdownMenuItem
                              className="text-red-600"
                              onClick={() => remove(campaign.id)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
