import { NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import { uploadAsset } from "@/server/services/assets";

export async function POST(request: Request) {
  try {
    const workspace = await requireWorkspace();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: { message: "file is required" } }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const asset = await uploadAsset({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      body: buffer,
      altText: String(form.get("altText") || ""),
    });

    return NextResponse.json({ ok: true, data: asset });
  } catch (error) {
    if (error instanceof AppError) {
      const payload = toErrorResponse(error);
      return NextResponse.json(payload, { status: error.statusCode });
    }
    console.error(error);
    return NextResponse.json({ error: { message: "Upload failed" } }, { status: 500 });
  }
}
