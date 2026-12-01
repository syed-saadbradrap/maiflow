import { withApiAuth, apiJson, readJsonBody } from "@/lib/api/http";
import { listInputSchema } from "@/lib/validations/audience";
import { createList, listLists } from "@/server/services/lists";

export async function GET(request: Request) {
  return withApiAuth(request, "lists:read", async (auth) => {
    const lists = await listLists(auth.organizationId);
    return apiJson({ items: lists });
  });
}

export async function POST(request: Request) {
  return withApiAuth(request, "lists:write", async (auth) => {
    const body = await readJsonBody(request);
    const input = listInputSchema.parse(body);
    const list = await createList({
      organizationId: auth.organizationId,
      userId: `api_key:${auth.id}`,
      name: input.name,
      description: input.description,
    });
    return apiJson({ list }, { status: 201 });
  });
}
