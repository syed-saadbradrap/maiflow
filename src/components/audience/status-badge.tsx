import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

const statusStyles: Record<string, string> = {
  subscribed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  unsubscribed: "bg-slate-100 text-slate-700 border-slate-200",
  bounced: "bg-amber-50 text-amber-800 border-amber-200",
  cleaned: "bg-slate-100 text-slate-600 border-slate-200",
  pending: "bg-sky-50 text-sky-700 border-sky-200",
  complained: "bg-red-50 text-red-700 border-red-200",
  suppressed: "bg-red-50 text-red-700 border-red-200",
  opted_in: "bg-emerald-50 text-emerald-700 border-emerald-200",
  opted_out: "bg-red-50 text-red-700 border-red-200",
  unknown: "bg-slate-100 text-slate-600 border-slate-200",
};

export function StatusBadge({ value }: { value: string }) {
  return (
    <Badge variant="outline" className={cn("capitalize", statusStyles[value] ?? "")}>
      {value.replaceAll("_", " ")}
    </Badge>
  );
}
