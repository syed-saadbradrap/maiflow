import { withApiAuth, apiJson, readJsonBody } from "@/lib/api/http";
import { campaignInputSchema } from "@/lib/validations/campaigns";
import { createCampaign, listCampaigns } from "@/server/services/campaigns";

export async function GET(request: Request) {
  return withApiAuth(request, "campaigns:read", async (auth) => {
    const items = await listCampaigns(auth.organizationId);
    return apiJson({ items });
  });
}

export async function POST(request: Request) {
  return withApiAuth(request, "campaigns:write", async (auth) => {
    const body = await readJsonBody(request);
    const input = campaignInputSchema.parse(body);
    const campaign = await createCampaign({
      organizationId: auth.organizationId,
      userId: `api_key:${auth.id}`,
      input,
    });
    return apiJson({ campaign }, { status: 201 });
  });
}
