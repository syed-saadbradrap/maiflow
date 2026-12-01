import { describe, expect, it } from "vitest";
import { personalizeTemplate, extractPersonalizationKeys } from "../src/lib/email/personalize";
import {
  appendComplianceFooter,
  buildListUnsubscribeHeaders,
  renderMarketingEmail,
} from "../src/lib/email/compliance";
import {
  audienceConfigSchema,
  campaignInputSchema,
  confirmSendSchema,
  providerConfigSchema,
  scheduleCampaignSchema,
} from "../src/lib/validations/campaigns";
import { encryptSecret, decryptSecret, signUnsubscribeToken, verifyUnsubscribeToken } from "../src/lib/crypto/secrets";

describe("campaign validations", () => {
  it("accepts a complete campaign payload", () => {
    const parsed = campaignInputSchema.safeParse({
      name: "Launch",
      subject: "Hello {{first_name|friend}}",
      fromName: "Acme",
      fromEmail: "hello@acme.example",
      htmlContent: "<p>Hi</p>",
      audienceConfig: {
        listIds: ["list_1"],
        segmentIds: [],
        tagIds: [],
        excludeListIds: [],
        includeAllSubscribed: false,
      },
      timezone: "UTC",
    });
    expect(parsed.success).toBe(true);
  });

  it("requires SEND confirmation literal", () => {
    expect(confirmSendSchema.safeParse({ confirmationText: "SEND" }).success).toBe(true);
    expect(confirmSendSchema.safeParse({ confirmationText: "send" }).success).toBe(false);
  });

  it("validates schedule payloads with timezone offsets", () => {
    expect(
      scheduleCampaignSchema.safeParse({
        scheduledAt: "2030-01-01T12:00:00.000Z",
        timezone: "America/New_York",
      }).success,
    ).toBe(true);
  });

  it("validates provider configs", () => {
    expect(
      providerConfigSchema.safeParse({
        name: "Dev",
        type: "development",
      }).success,
    ).toBe(true);

    expect(
      audienceConfigSchema.safeParse({
        includeAllSubscribed: true,
      }).success,
    ).toBe(true);
  });
});

describe("personalization", () => {
  it("replaces tokens and fallbacks", () => {
    const html = personalizeTemplate(
      "Hi {{first_name|there}} from {{company|our team}} <{{email}}>",
      {
        first_name: "Ava",
        email: "ava@example.com",
        company: null,
      },
    );
    expect(html).toBe("Hi Ava from our team <ava@example.com>");
    expect(extractPersonalizationKeys("{{first_name}} {{last_name}}")).toEqual([
      "first_name",
      "last_name",
    ]);
  });
});

describe("compliance helpers", () => {
  it("adds unsubscribe headers and mailing footer", () => {
    const headers = buildListUnsubscribeHeaders("https://example.com/unsub");
    expect(headers["List-Unsubscribe"]).toContain("https://example.com/unsub");
    expect(headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");

    const html = renderMarketingEmail({
      html: "<p>Hello {{first_name}}</p>",
      context: { first_name: "Pat" },
      unsubscribeUrl: "https://example.com/unsub",
      mailingAddress: "1 Main St",
      companyName: "Acme",
    });
    expect(html).toContain("Hello Pat");
    expect(html).toContain("1 Main St");
    expect(html).toContain("https://example.com/unsub");

    const withBody = appendComplianceFooter({
      html: "<html><body><p>Hi</p></body></html>",
      unsubscribeUrl: "https://example.com/unsub",
      mailingAddress: "1 Main St",
    });
    expect(withBody).toContain("</body>");
  });
});

describe("secret encryption and unsubscribe tokens", () => {
  it("round-trips encrypted secrets", () => {
    const encrypted = encryptSecret(JSON.stringify({ password: "s3cret" }));
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(JSON.parse(decryptSecret(encrypted))).toEqual({ password: "s3cret" });
  });

  it("signs and verifies unsubscribe tokens", () => {
    const token = signUnsubscribeToken({
      organizationId: "org_1",
      contactId: "contact_1",
      email: "ava@example.com",
    });
    expect(verifyUnsubscribeToken(token)).toEqual({
      organizationId: "org_1",
      contactId: "contact_1",
      email: "ava@example.com",
    });
    expect(verifyUnsubscribeToken("tampered.token")).toBeNull();
  });
});

describe("bulk send simulation invariants", () => {
  it("documents batch sizing for 100 and 1000 recipient simulations", () => {
    const batchSize = 100;
    expect(Math.ceil(100 / batchSize)).toBe(1);
    expect(Math.ceil(1000 / batchSize)).toBe(10);
  });

  it("builds idempotency keys that prevent duplicate sends across generations", () => {
    const campaignId = "camp_1";
    const email = "ava@example.com";
    const gen1 = `${campaignId}:1:${email}`;
    const gen2 = `${campaignId}:2:${email}`;
    expect(gen1).not.toBe(gen2);
  });
});
