import { ZodError } from "zod";
import { AppError, toErrorResponse } from "@/lib/errors";

export function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  if (error instanceof ZodError) {
    return {
      ok: false as const,
      message: error.issues[0]?.message ?? "Validation failed",
      code: "VALIDATION_ERROR",
      details: error.issues,
    };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}