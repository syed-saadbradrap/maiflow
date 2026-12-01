import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const protectedPrefixes = [
  "/admin",
  "/dashboard",
  "/campaigns",
  "/automations",
  "/audience",
  "/contacts",
  "/lists",
  "/tags",
  "/segments",
  "/signup-forms",
  "/landing-pages",
  "/email-templates",
  "/reports",
  "/integrations",
  "/settings",
];

const authRoutes = ["/login", "/signup", "/forgot-password", "/reset-password", "/accept-invitation"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);
  const isProtected = protectedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthRoute = authRoutes.some((route) => pathname === route);

  if (isProtected && !sessionCookie) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Keep accept-invitation reachable while signed in; other auth pages bounce to dashboard.
  if (isAuthRoute && sessionCookie && pathname !== "/accept-invitation") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/dashboard/:path*",
    "/campaigns/:path*",
    "/automations/:path*",
    "/audience/:path*",
    "/contacts/:path*",
    "/lists/:path*",
    "/tags/:path*",
    "/segments/:path*",
    "/signup-forms/:path*",
    "/landing-pages/:path*",
    "/email-templates/:path*",
    "/reports/:path*",
    "/integrations/:path*",
    "/settings/:path*",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/accept-invitation",
  ],
};
