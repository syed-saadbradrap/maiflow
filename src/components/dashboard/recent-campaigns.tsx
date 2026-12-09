import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatNumber, formatPercent, rate } from "@/lib/utils/format";

type CampaignRow = {
  id: string;
  name: string;
  status: string;
  sentAt: Date | null;
  emailsSent: number;
  emailsOpened: number;
  emailsClicked: number;
};

function statusVariant(status: string): "default" | "secondary" | "warning" | "outline" {
  switch (status) {
    case "sent":
      return "default";
    case "scheduled":
      return "warning";
    case "draft":
      return "secondary";
    default:
      return "outline";
  }
}

export function RecentCampaigns({ campaigns }: { campaigns: CampaignRow[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Recent campaigns</CardTitle>
          <CardDescription>Latest campaigns in this workspace</CardDescription>
        </div>
        <Link href="/campaigns" className="text-sm font-medium text-emerald-700 hover:underline">
          View all
        </Link>
      </CardHeader>
      <CardContent>
        {campaigns.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
            No campaigns yet.{" "}
            <Link href="/campaigns/new" className="font-medium text-emerald-700 hover:underline">
              Create one
            </Link>
            .
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                  <th className="pb-3 font-medium">Campaign</th>
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Sent</th>
                  <th className="pb-3 font-medium">Open rate</th>
                  <th className="pb-3 font-medium">Click rate</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((campaign) => (
                  <tr key={campaign.id} className="border-b border-slate-50 last:border-0">
                    <td className="py-3 font-medium text-slate-900">
                      <Link
                        href={`/campaigns/${campaign.id}`}
                        className="hover:text-emerald-700 hover:underline"
                      >
                        {campaign.name}
                      </Link>
                    </td>
                    <td className="py-3">
                      <Badge variant={statusVariant(campaign.status)}>{campaign.status}</Badge>
                    </td>
                    <td className="py-3 text-slate-600">
                      {campaign.sentAt ? `${formatNumber(campaign.emailsSent)} · ${formatDate(campaign.sentAt)}` : "—"}
                    </td>
                    <td className="py-3 text-slate-600">
                      {formatPercent(rate(campaign.emailsOpened, campaign.emailsSent))}
                    </td>
                    <td className="py-3 text-slate-600">
                      {formatPercent(rate(campaign.emailsClicked, campaign.emailsSent))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
