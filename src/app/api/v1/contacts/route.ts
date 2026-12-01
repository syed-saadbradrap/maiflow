import { withApiAuth, apiJson, readJsonBody } from "@/lib/api/http";
import { contactInputSchema, contactListQuerySchema } from "@/lib/validations/audience";
import { createContact, listContacts } from "@/server/services/contacts";

export async function GET(request: Request) {
  return withApiAuth(request, "contacts:read", async (auth) => {
    const url = new URL(request.url);
    const query = contactListQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    const result = await listContacts(auth.organizationId, query);
    return apiJson(result);
  });
}

export async function POST(request: Request) {
  return withApiAuth(request, "contacts:write", async (auth) => {
    const body = await readJsonBody(request);
    const input = contactInputSchema.parse(body);
    const contact = await createContact({
      organizationId: auth.organizationId,
      userId: `api_key:${auth.id}`,
      input,
    });
    return apiJson({ contact }, { status: 201 });
  });
}
