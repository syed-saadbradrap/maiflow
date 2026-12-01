import { Badge } from "@/components/ui/badge";

const STATUS_VARIANT: Record<
  string,
  "default" | "secondary" | "warning" | "outline" | "danger"
> = {
  draft: "secondary",
  scheduled: "warning",
  queued: "outline",
  sending: "default",
  sent: "default",
  paused: "warning",
  cancelled: "outline",
  failed: "danger",
};

export function CampaignStatusBadge({ status }: { status: string }) {
  return <Badge variant={STATUS_VARIANT[status] ?? "outline"}>{status}</Badge>;
}
