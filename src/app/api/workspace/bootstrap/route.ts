import { NextResponse } from "next/server";
import { z } from "zod";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/server/audit";

const bodySchema = z.object({
  organizationId: z.string().min(1),
});

/**
 * Ensures organization settings + billing rows exist after Better Auth org creation.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const json = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: parsed.data.organizationId,
        userId: session.user.id,
      },
    },
  });

  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.$transaction([
    prisma.organizationSettings.upsert({
      where: { organizationId: parsed.data.organizationId },
      create: { organizationId: parsed.data.organizationId },
      update: {},
    }),
    prisma.billingAccount.upsert({
      where: { organizationId: parsed.data.organizationId },
      create: {
        organizationId: parsed.data.organizationId,
        plan: "free",
        status: "active",
      },
      update: {},
    }),
  ]);

  await writeAuditLog({
    action: "organization.bootstrapped",
    organizationId: parsed.data.organizationId,
    userId: session.user.id,
    resourceType: "organization",
    resourceId: parsed.data.organizationId,
  });

  return NextResponse.json({ ok: true });
}
