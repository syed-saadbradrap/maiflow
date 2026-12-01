import { withApiAuth, apiJson, readJsonBody } from "@/lib/api/http";
import { contactUpdateSchema } from "@/lib/validations/audience";
import { getContact, updateContact } from "@/server/services/contacts";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError } from "@/lib/errors";

export async function GET(
  request: Request,
  context: { params: Promise<{ contactId: string }> },
) {
  return withApiAuth(request, "contacts:read", async (auth) => {
    const { contactId } = await context.params;
    const contact = await getContact(auth.organizationId, contactId);
    return apiJson({ contact });
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ contactId: string }> },
) {
  return withApiAuth(request, "contacts:write", async (auth) => {
    const { contactId } = await context.params;
    const body = await readJsonBody(request);
    const input = contactUpdateSchema.parse(body);
    const contact = await updateContact({
      organizationId: auth.organizationId,
      userId: `api_key:${auth.id}`,
      contactId,
      input,
    });
    return apiJson({ contact });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ contactId: string }> },
) {
  return withApiAuth(request, "contacts:write", async (auth) => {
    const { contactId } = await context.params;
    const existing = await prisma.contact.findFirst({
      where: { id: contactId, organizationId: auth.organizationId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundError("Contact not found");
    await prisma.contact.delete({ where: { id: contactId } });
    return apiJson({ deleted: true });
  });
}
