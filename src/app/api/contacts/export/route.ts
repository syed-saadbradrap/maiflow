import { NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/auth/session";
import { contactListQuerySchema } from "@/lib/validations/audience";
import { exportContactsCsv } from "@/server/services/contacts";
import { toErrorResponse } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const workspace = await requireWorkspace();
    const url = new URL(request.url);
    const query = contactListQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    const csv = await exportContactsCsv(workspace.organizationId, query);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mailflow-contacts-${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    const response = toErrorResponse(error);
    return NextResponse.json(response.error, { status: response.status });
  }
}
