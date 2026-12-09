import { requireRole } from "@/lib/auth/session";
import { ForbiddenError } from "@/lib/errors";
import { listOutboundWebhooks } from "@/server/services/outbound-webhooks";
import { WebhooksPanel } from "@/components/settings/webhooks-panel";
import { AdminAccessCard } from "@/components/settings/admin-access-card";

export const instant = false;

export default async function WebhooksSettingsPage() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const webhooks = await listOutboundWebhooks(workspace.organizationId);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Webhooks</h1>
          <p className="mt-1 text-sm text-slate-500">
            Signed outbound events with retries, delivery logs, and status tracking.
          </p>
        </div>
        <WebhooksPanel
          initialWebhooks={webhooks.map((webhook) => ({
            id: webhook.id,
            name: webhook.name,
            url: webhook.url,
            events: webhook.events,
            status: webhook.status,
            failureCount: webhook.failureCount,
            lastDeliveredAt: webhook.lastDeliveredAt?.toISOString() ?? null,
            lastError: webhook.lastError,
            deliveries: webhook.deliveries.map((delivery) => ({
              id: delivery.id,
              eventType: delivery.eventType,
              status: delivery.status,
              attempts: delivery.attempts,
              responseCode: delivery.responseCode,
              lastError: delivery.lastError,
              createdAt: delivery.createdAt.toISOString(),
            })),
          }))}
        />
      </div>
    );
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Webhooks</h1>
            <p className="mt-1 text-sm text-slate-500">
              Signed outbound events with retries, delivery logs, and status tracking.
            </p>
          </div>
          <AdminAccessCard />
        </div>
      );
    }
    throw error;
  }
}