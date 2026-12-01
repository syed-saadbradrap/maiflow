import { NextResponse } from "next/server";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  authenticateApiKey,
  requireApiPermission,
  type AuthenticatedApiKey,
} from "@/server/services/api-keys";
import type { ApiPermission } from "@/lib/api/permissions";
import { enforceRateLimit } from "@/lib/redis/rate-limit";

export async function withApiAuth(
  request: Request,
  permission: ApiPermission,
  handler: (auth: AuthenticatedApiKey, request: Request) => Promise<Response>,
) {
  try {
    const header = request.headers.get("authorization");
    const apiKeyHeader = request.headers.get("x-api-key");
    const rawKey = apiKeyHeader || (header?.startsWith("Bearer ") ? header.slice(7) : null);
    const auth = await authenticateApiKey(rawKey);

    await enforceRateLimit({
      key: `api:${auth.organizationId}:${auth.id}`,
      limit: Number(process.env.API_RATE_LIMIT_PER_MINUTE ?? 120),
      windowSeconds: 60,
    });

    requireApiPermission(auth, permission);
    return await handler(auth, request);
  } catch (error) {
    return apiError(error);
  }
}

export function apiJson(data: unknown, init?: { status?: number }) {
  return NextResponse.json(data, { status: init?.status ?? 200 });
}

export function apiError(error: unknown) {
  const mapped = toErrorResponse(error);
  if (!(error instanceof AppError)) {
    console.error(error);
  }
  return NextResponse.json(mapped.error, { status: mapped.status });
}

export async function readJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new AppError("Invalid JSON body", { code: "INVALID_JSON", statusCode: 400 });
  }
}
