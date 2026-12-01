import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyUnsubscribeToken } from "@/lib/crypto/secrets";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }

  const contact = await prisma.contact.findFirst({
    where: {
      organizationId: payload.organizationId,
      id: payload.contactId,
      email: payload.email,
    },
  });

  if (!contact) {
    return new NextResponse(renderPage("Unsubscribe link is invalid or expired."), {
      status: 404,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  if (contact.status !== "unsubscribed") {
    await prisma.$transaction([
      prisma.contact.update({
        where: { id: contact.id },
        data: {
          status: "unsubscribed",
          consentStatus: "opted_out",
          unsubscribedAt: new Date(),
          lastActivityAt: new Date(),
        },
      }),
      prisma.consentEvent.create({
        data: {
          organizationId: contact.organizationId,
          contactId: contact.id,
          status: "opted_out",
          source: "unsubscribe_link",
        },
      }),
      prisma.contactEvent.create({
        data: {
          organizationId: contact.organizationId,
          contactId: contact.id,
          type: "unsubscribed",
          title: "Contact unsubscribed",
          description: "Via email unsubscribe link",
        },
      }),
    ]);

    const { exitAutomationsForUnsubscribedContact } = await import(
      "@/server/services/automation-triggers"
    );
    await exitAutomationsForUnsubscribedContact({
      organizationId: contact.organizationId,
      contactId: contact.id,
    });

    const recentRecipient = await prisma.campaignRecipient.findFirst({
      where: {
        organizationId: contact.organizationId,
        contactId: contact.id,
        status: { in: ["sent", "delivered"] },
      },
      orderBy: { sentAt: "desc" },
    });
    if (recentRecipient) {
      await prisma.campaign.update({
        where: { id: recentRecipient.campaignId },
        data: { emailsUnsubscribed: { increment: 1 } },
      });
      await prisma.emailTrackingEvent.create({
        data: {
          organizationId: contact.organizationId,
          campaignId: recentRecipient.campaignId,
          recipientId: recentRecipient.id,
          contactId: contact.id,
          type: "unsubscribe",
          isUnique: true,
        },
      });
    }
  }

  return new NextResponse(
    renderPage("You have been unsubscribed and will no longer receive marketing emails from this sender."),
    {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    },
  );
}

export async function POST(request: Request) {
  // One-click List-Unsubscribe-Post support
  return GET(request);
}

function renderPage(message: string) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Unsubscribe · MailFlow</title>
    <style>
      body { font-family: ui-sans-serif, system-ui, sans-serif; background:#f8fafc; color:#0f172a; display:flex; min-height:100vh; align-items:center; justify-content:center; margin:0; }
      .card { background:white; border:1px solid #e2e8f0; border-radius:16px; padding:32px; max-width:480px; box-shadow:0 10px 30px rgba(15,23,42,.06); }
      h1 { margin:0 0 12px; font-size:24px; }
      p { margin:0; color:#475569; line-height:1.6; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>MailFlow</h1>
      <p>${message}</p>
    </div>
  </body>
</html>`;
}
