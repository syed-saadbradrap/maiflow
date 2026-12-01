import { NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/auth/session";
import { buildImportErrorCsv, getImport } from "@/server/services/imports";
import { toErrorResponse } from "@/lib/errors";

export async function GET(
  _request: Request,
  context: { params: Promise<{ importId: string }> },
) {
  try {
    const workspace = await requireWorkspace();
    const { importId } = await context.params;
    const record = await getImport(workspace.organizationId, importId);
    const csv = buildImportErrorCsv(record.errorReport);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mailflow-import-errors-${importId}.csv"`,
      },
    });
  } catch (error) {
    const response = toErrorResponse(error);
    return NextResponse.json(response.error, { status: response.status });
  }
}
