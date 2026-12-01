import { withApiAuth, apiJson, readJsonBody } from "@/lib/api/http";
import { tagInputSchema } from "@/lib/validations/audience";
import { createTag, listTags } from "@/server/services/tags";

export async function GET(request: Request) {
  return withApiAuth(request, "tags:read", async (auth) => {
    const tags = await listTags(auth.organizationId);
    return apiJson({ items: tags });
  });
}

export async function POST(request: Request) {
  return withApiAuth(request, "tags:write", async (auth) => {
    const body = await readJsonBody(request);
    const input = tagInputSchema.parse(body);
    const tag = await createTag({
      organizationId: auth.organizationId,
      userId: `api_key:${auth.id}`,
      name: input.name,
      color: input.color,
    });
    return apiJson({ tag }, { status: 201 });
  });
}
