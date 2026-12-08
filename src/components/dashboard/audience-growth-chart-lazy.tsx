"use client";

import dynamic from "next/dynamic";

const AudienceGrowthChart = dynamic(
  () => import("@/components/dashboard/audience-growth-chart").then((mod) => mod.AudienceGrowthChart),
  {
    ssr: false,
    loading: () => <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />,
  },
);

export function AudienceGrowthChartLazy(props: {
  data: Array<{ label: string; contacts: number }>;
  isDemo: boolean;
}) {
  return <AudienceGrowthChart {...props} />;
}
