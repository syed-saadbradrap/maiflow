import { withApiAuth, apiJson, readJsonBody } from "@/lib/api/http";
import { segmentInputSchema } from "@/lib/validations/audience";
import { createSegment, listSegments } from "@/server/services/segments";

export async function GET(request: Request) {
  return withApiAuth(request, "segments:read", async (auth) => {
    const segments = await listSegments(auth.organizationId, { withCounts: true });
    return apiJson({ items: segments });
  });
}

export async function POST(request: Request) {
  return withApiAuth(request, "segments:write", async (auth) => {
    const body = await readJsonBody(request);
    const input = segmentInputSchema.parse(body);
    const segment = await createSegment({
      organizationId: auth.organizationId,
      userId: `api_key:${auth.id}`,
      name: input.name,
      description: input.description,
      rules: input.rules,
    });
    return apiJson({ segment }, { status: 201 });
  });
}
