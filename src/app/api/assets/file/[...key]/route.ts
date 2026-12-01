import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { resolveLocalUploadPath } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> },
) {
  try {
    const workspace = await requireWorkspace();
    const { key } = await context.params;
    const storageKey = decodeURIComponent(key.join("/"));

    const asset = await prisma.mediaAsset.findFirst({
      where: {
        organizationId: workspace.organizationId,
        storageKey,
        storageProvider: "local",
      },
    });
    if (!asset) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const filePath = resolveLocalUploadPath(storageKey);
    const body = await readFile(filePath);
    return new NextResponse(body, {
      headers: {
        "Content-Type": asset.mimeType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
