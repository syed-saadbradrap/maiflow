"use server";

import { requireWorkspace } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  getAutomationPerformanceReport,
  getCampaignReport,
  getContactEngagementReport,
  getListPerformanceReport,
  getSegmentPerformanceReport,
  getWorkspaceAnalytics,
  toCsv,
} from "@/server/services/analytics";
import { resolveAnalyticsRange } from "@/lib/analytics/range";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

export async function getWorkspaceAnalyticsAction(raw?: {
  preset?: string;
  from?: string;
  to?: string;
}) {
  try {
    const workspace = await requireWorkspace();
    const data = await getWorkspaceAnalytics(workspace.organizationId, raw);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getCampaignReportAction(campaignId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getCampaignReport(workspace.organizationId, campaignId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getReportsBundleAction(raw?: {
  preset?: string;
  from?: string;
  to?: string;
}) {
  try {
    const workspace = await requireWorkspace();
    const range = resolveAnalyticsRange(raw ?? { preset: "30d" });
    const [workspaceAnalytics, contacts, lists, segments, automations] = await Promise.all([
      getWorkspaceAnalytics(workspace.organizationId, raw),
      getContactEngagementReport(workspace.organizationId, range),
      getListPerformanceReport(workspace.organizationId),
      getSegmentPerformanceReport(workspace.organizationId),
      getAutomationPerformanceReport(workspace.organizationId),
    ]);
    return {
      ok: true as const,
      data: {
        workspaceAnalytics: {
          ...workspaceAnalytics,
          range: {
            ...workspaceAnalytics.range,
            from: workspaceAnalytics.range.from.toISOString(),
            to: workspaceAnalytics.range.to.toISOString(),
          },
        },
        contacts: contacts.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
        })),
        lists,
        segments: segments.map((item) => ({
          ...item,
          updatedAt: item.updatedAt.toISOString(),
        })),
        automations,
      },
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function exportAnalyticsCsvAction(params: {
  kind: "workspace" | "lists" | "automations" | "contacts" | "campaign";
  campaignId?: string;
  preset?: string;
  from?: string;
  to?: string;
}) {
  try {
    const workspace = await requireWorkspace();
    const range = resolveAnalyticsRange(params);

    if (params.kind === "campaign" && params.campaignId) {
      const report = await getCampaignReport(workspace.organizationId, params.campaignId);
      const csv = toCsv([
        {
          campaign: report.campaign.name,
          subject: report.campaign.subject,
          sent: report.campaign.sent,
          delivered: report.campaign.delivered,
          opens: report.campaign.opens,
          uniqueOpens: report.campaign.uniqueOpens,
          clicks: report.campaign.clicks,
          uniqueClicks: report.campaign.uniqueClicks,
          bounces: report.campaign.bounces,
          unsubscribes: report.campaign.unsubscribes,
          complaints: report.campaign.complaints,
        },
        ...report.links.map((link) => ({
          linkUrl: link.url,
          totalClicks: link.totalClicks,
          uniqueClicks: link.uniqueClicks,
        })),
      ]);
      return { ok: true as const, filename: `campaign-${params.campaignId}.csv`, csv };
    }

    if (params.kind === "lists") {
      const rows = await getListPerformanceReport(workspace.organizationId);
      return { ok: true as const, filename: "list-performance.csv", csv: toCsv(rows) };
    }
    if (params.kind === "automations") {
      const rows = await getAutomationPerformanceReport(workspace.organizationId);
      return { ok: true as const, filename: "automation-performance.csv", csv: toCsv(rows) };
    }
    if (params.kind === "contacts") {
      const rows = await getContactEngagementReport(workspace.organizationId, range);
      return {
        ok: true as const,
        filename: "contact-engagement.csv",
        csv: toCsv(
          rows.map((row) => ({
            type: row.type,
            email: row.contact.email,
            title: row.title,
            createdAt: row.createdAt.toISOString(),
          })),
        ),
      };
    }

    const analytics = await getWorkspaceAnalytics(workspace.organizationId, params);
    const csv = toCsv([
      {
        range: analytics.range.label,
        totalAudience: analytics.cards.totalAudience,
        audienceGrowth: analytics.cards.audienceGrowth,
        campaignsSent: analytics.cards.campaignsSent,
        emailsDelivered: analytics.cards.emailsDelivered,
        openRate: analytics.cards.openRate,
        clickRate: analytics.cards.clickRate,
        bounceRate: analytics.cards.bounceRate,
        unsubscribeRate: analytics.cards.unsubscribeRate,
        sent: analytics.totals.sent,
        delivered: analytics.totals.delivered,
        opens: analytics.totals.opens,
        uniqueOpens: analytics.totals.uniqueOpens,
        clicks: analytics.totals.clicks,
        uniqueClicks: analytics.totals.uniqueClicks,
        hardBounces: analytics.totals.hardBounces,
        softBounces: analytics.totals.softBounces,
        unsubscribes: analytics.totals.unsubscribes,
        complaints: analytics.totals.complaints,
      },
    ]);
    return { ok: true as const, filename: "workspace-analytics.csv", csv };
  } catch (error) {
    return actionError(error);
  }
}
