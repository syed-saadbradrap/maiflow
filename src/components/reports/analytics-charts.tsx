"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AnalyticsCharts(props: {
  audienceGrowth: Array<{ label: string; contacts: number }>;
  dailySending: Array<{ label: string; sent: number; delivered: number }>;
  engagement: Array<{ label: string; opens: number; clicks: number }>;
  campaignPerformance: Array<{ name: string; openRate: number; clickRate: number }>;
  subscribersOverTime: Array<{ label: string; total: number }>;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard title="Audience growth" description="New contacts in selected range">
        <AreaChart data={props.audienceGrowth}>
          <defs>
            <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#059669" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} width={32} />
          <Tooltip />
          <Area type="monotone" dataKey="contacts" stroke="#059669" fill="url(#ag)" strokeWidth={2} />
        </AreaChart>
      </ChartCard>

      <ChartCard title="Subscribers over time" description="Cumulative subscribed audience estimate">
        <LineChart data={props.subscribersOverTime}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} width={36} />
          <Tooltip />
          <Line type="monotone" dataKey="total" stroke="#0f766e" strokeWidth={2} dot={false} />
        </LineChart>
      </ChartCard>

      <ChartCard title="Daily email sending" description="Tracked sent and delivered events">
        <BarChart data={props.dailySending}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} width={32} />
          <Tooltip />
          <Legend />
          <Bar dataKey="sent" fill="#34d399" radius={[4, 4, 0, 0]} />
          <Bar dataKey="delivered" fill="#059669" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartCard>

      <ChartCard title="Engagement" description="Tracked opens and clicks (opens may include scanners)">
        <LineChart data={props.engagement}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} width={32} />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="opens" stroke="#2563eb" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="clicks" stroke="#d97706" strokeWidth={2} dot={false} />
        </LineChart>
      </ChartCard>

      <ChartCard
        title="Campaign performance"
        description="Open and click rates for recent campaigns"
        className="xl:col-span-2"
      >
        <BarChart data={props.campaignPerformance}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} width={32} />
          <Tooltip />
          <Legend />
          <Bar dataKey="openRate" name="Open %" fill="#2563eb" radius={[4, 4, 0, 0]} />
          <Bar dataKey="clickRate" name="Click %" fill="#d97706" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartCard>
    </div>
  );
}

function ChartCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description: string;
  children: React.ReactElement;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
