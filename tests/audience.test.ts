import { describe, expect, it } from "vitest";
import { isValidEmail, normalizeEmail } from "../src/lib/audience/email";
import { isProtectedFromReactivation, mergeImportStatus } from "../src/lib/audience/compliance";
import { segmentRulesToWhere } from "../src/lib/audience/segments";
import {
  contactInputSchema,
  contactListQuerySchema,
  importOptionsSchema,
  segmentRulesSchema,
} from "../src/lib/validations/audience";

describe("email helpers", () => {
  it("normalizes and validates emails", () => {
    expect(normalizeEmail("  Ava@Example.COM ")).toBe("ava@example.com");
    expect(isValidEmail("ava@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
  });
});

describe("compliance guards", () => {
  it("protects unsubscribed and suppressed contacts from reactivation", () => {
    expect(
      isProtectedFromReactivation({
        status: "unsubscribed",
        suppressed: false,
        consentStatus: "opted_out",
      }),
    ).toBe(true);

    expect(
      isProtectedFromReactivation({
        status: "subscribed",
        suppressed: true,
        consentStatus: "opted_in",
      }),
    ).toBe(true);

    const merged = mergeImportStatus({
      existing: {
        status: "unsubscribed",
        suppressed: false,
        consentStatus: "opted_out",
      },
      incomingStatus: "subscribed",
      incomingConsent: "opted_in",
    });

    expect(merged.status).toBe("unsubscribed");
    expect(merged.consentStatus).toBe("opted_out");
    expect(merged.reactivated).toBe(false);
  });
});

describe("audience validations", () => {
  it("validates contact payloads and list queries", () => {
    expect(
      contactInputSchema.safeParse({
        email: "person@example.com",
        firstName: "Pat",
        consentStatus: "opted_in",
      }).success,
    ).toBe(true);

    expect(contactInputSchema.safeParse({ email: "bad" }).success).toBe(false);

    expect(
      contactListQuerySchema.safeParse({
        q: "ava",
        page: "2",
        sort: "email",
        order: "asc",
      }).success,
    ).toBe(true);

    expect(
      importOptionsSchema.safeParse({
        source: "csv_import",
        consentStatus: "pending",
        tagIds: [],
      }).success,
    ).toBe(true);
  });

  it("compiles segment rules into org-scoped filters", () => {
    const rules = segmentRulesSchema.parse({
      operator: "and",
      conditions: [
        { field: "status", op: "eq", value: "subscribed" },
        {
          operator: "or",
          conditions: [
            { field: "tag", op: "in", value: ["tag_1"] },
            { field: "email", op: "contains", value: "@example.com" },
          ],
        },
        { field: "engagement.opens", op: "gte", value: 1 },
      ],
    });

    const where = segmentRulesToWhere("org_1", rules);
    expect(where.organizationId).toBe("org_1");
    expect(where.AND).toBeTruthy();
  });
});
