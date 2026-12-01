export class AppError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(message: string, options?: { code?: string; statusCode?: number; details?: unknown }) {
    super(message);
    this.name = "AppError";
    this.code = options?.code ?? "APP_ERROR";
    this.statusCode = options?.statusCode ?? 400;
    this.details = options?.details;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, { code: "UNAUTHORIZED", statusCode: 401 });
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, { code: "FORBIDDEN", statusCode: 403 });
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, { code: "NOT_FOUND", statusCode: 404 });
    this.name = "NotFoundError";
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", details?: unknown) {
    super(message, { code: "VALIDATION_ERROR", statusCode: 422, details });
    this.name = "ValidationError";
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests. Please try again later.") {
    super(message, { code: "RATE_LIMITED", statusCode: 429 });
    this.name = "RateLimitError";
  }
}

export class EntitlementError extends AppError {
  constructor(message = "Plan limit reached", details?: unknown) {
    super(message, { code: "PLAN_LIMIT", statusCode: 402, details });
    this.name = "EntitlementError";
  }
}

export class ConfigurationError extends AppError {
  constructor(message = "Required configuration is missing", details?: unknown) {
    super(message, { code: "CONFIGURATION_ERROR", statusCode: 503, details });
    this.name = "ConfigurationError";
  }
}

export function toErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return {
      error: {
        message: error.message,
        code: error.code,
        details: error.details,
      },
      status: error.statusCode,
    };
  }

  return {
    error: {
      message: "An unexpected error occurred",
      code: "INTERNAL_ERROR",
    },
    status: 500,
  };
}
