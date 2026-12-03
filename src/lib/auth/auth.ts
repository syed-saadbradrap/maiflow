import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { organization } from "better-auth/plugins/organization";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db/prisma";
import { createLogger } from "@/lib/logger";
import { writeAuditLog } from "@/server/audit";

const log = createLogger("auth");

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function resolveAuthBaseUrl() {
  const fallback =
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

  // Vercel serves the same deployment on multiple hosts (project alias + *.vercel.app).
  // Dynamic baseURL accepts those hosts instead of failing with "Invalid origin".
  return {
    allowedHosts: [
      "localhost:*",
      "127.0.0.1:*",
      "mailflow-nine-khaki.vercel.app",
      "mailflow-syed-8387s-projects.vercel.app",
      "mailflow-*-syed-8387s-projects.vercel.app",
      "mailflow-git-*-syed-8387s-projects.vercel.app",
    ],
    protocol: "https" as const,
    fallback,
  };
}

function resolveAuthSecret() {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return "mailflow-build-placeholder-secret-min-32-chars";
  }
  if (process.env.VERCEL) {
    log.error("BETTER_AUTH_SECRET is missing — set it in Vercel Project Settings → Environment Variables");
  }
  return secret || "mailflow-dev-secret-change-me-32chars-min";
}

export const auth = betterAuth({
  appName: "MailFlow",
  baseURL: resolveAuthBaseUrl(),
  secret: resolveAuthSecret(),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    sendResetPassword: async ({ user, url }) => {
      // Never log the full reset URL (contains a secret token). Wire SMTP/SES for production delivery.
      log.info(
        { email: user.email, hasUrl: Boolean(url), path: "/reset-password" },
        "Password reset email requested",
      );
      if (process.env.NODE_ENV !== "production" && process.env.LOG_AUTH_LINKS === "true") {
        log.debug({ email: user.email }, "Set LOG_AUTH_LINKS=true intentionally; URL omitted from structured logs");
        console.info(`[auth] password reset for ${user.email}: ${url}`);
      }
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      log.info(
        { email: user.email, hasUrl: Boolean(url), path: "/verify-email" },
        "Email verification requested",
      );
      if (process.env.NODE_ENV !== "production" && process.env.LOG_AUTH_LINKS === "true") {
        console.info(`[auth] verification for ${user.email}: ${url}`);
      }
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
  },
  plugins: [
    organization({
      allowUserToCreateOrganization: true,
      organizationLimit: 10,
      membershipLimit: 50,
      creatorRole: "owner",
      invitationExpiresIn: 60 * 60 * 48,
      sendInvitationEmail: async (data) => {
        const baseUrl =
          process.env.BETTER_AUTH_URL ??
          process.env.NEXT_PUBLIC_APP_URL ??
          "https://mailflow-nine-khaki.vercel.app";
        const url = `${baseUrl}/accept-invitation?invitationId=${data.id}`;
        log.info(
          {
            email: data.email,
            organizationId: data.organization.id,
            invitationId: data.id,
            hasUrl: true,
          },
          "Workspace invitation email requested",
        );
        if (process.env.NODE_ENV !== "production" && process.env.LOG_AUTH_LINKS === "true") {
          console.info(`[auth] invitation for ${data.email}: ${url}`);
        }
      },
    }),
    nextCookies(),
  ],
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await writeAuditLog({
            action: "user.created",
            userId: user.id,
            resourceType: "user",
            resourceId: user.id,
            metadata: { email: user.email },
          });
        },
      },
    },
    session: {
      create: {
        after: async (session) => {
          const activeOrganizationId =
            "activeOrganizationId" in session && typeof session.activeOrganizationId === "string"
              ? session.activeOrganizationId
              : null;

          await writeAuditLog({
            action: "session.created",
            userId: session.userId,
            organizationId: activeOrganizationId,
            resourceType: "session",
            resourceId: session.id,
          });
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;

export async function ensureOrganizationForUser(params: {
  userId: string;
  organizationName: string;
}) {
  const baseSlug = slugify(params.organizationName) || "workspace";
  let slug = baseSlug;
  let attempt = 0;

  while (attempt < 5) {
    const existing = await prisma.organization.findUnique({ where: { slug } });
    if (!existing) break;
    attempt += 1;
    slug = `${baseSlug}-${attempt + 1}`;
  }

  const organizationRecord = await prisma.organization.create({
    data: {
      name: params.organizationName,
      slug,
      members: {
        create: {
          userId: params.userId,
          role: "owner",
        },
      },
      settings: {
        create: {},
      },
      billing: {
        create: {
          plan: "free",
          status: "active",
        },
      },
    },
  });

  await writeAuditLog({
    action: "organization.created",
    organizationId: organizationRecord.id,
    userId: params.userId,
    resourceType: "organization",
    resourceId: organizationRecord.id,
    metadata: { name: organizationRecord.name, slug: organizationRecord.slug },
  });

  return organizationRecord;
}
