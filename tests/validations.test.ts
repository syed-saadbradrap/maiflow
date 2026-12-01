import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "../src/lib/validations/auth";
import { formatPercent, rate } from "../src/lib/utils/format";

describe("auth validations", () => {
  it("accepts a valid signup payload", () => {
    const result = signupSchema.safeParse({
      name: "Alex Rivera",
      email: "alex@example.com",
      password: "Password123",
      organizationName: "Acme",
    });
    expect(result.success).toBe(true);
  });

  it("rejects weak passwords", () => {
    const result = signupSchema.safeParse({
      name: "Alex Rivera",
      email: "alex@example.com",
      password: "short",
      organizationName: "Acme",
    });
    expect(result.success).toBe(false);
  });

  it("validates login, forgot, and reset schemas", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: "a@b.com" }).success).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ token: "abc", password: "Password123" }).success,
    ).toBe(true);
  });
});

describe("format helpers", () => {
  it("calculates rates safely", () => {
    expect(rate(25, 100)).toBe(25);
    expect(rate(10, 0)).toBe(0);
    expect(formatPercent(12.345)).toBe("12.3%");
  });
});
