import { describe, expect, it } from "vitest";
import { mergeImportStatus } from "../src/lib/audience/compliance";

describe("import reactivation rules", () => {
  it("keeps bounced contacts suppressed from subscribed imports", () => {
    const result = mergeImportStatus({
      existing: {
        status: "bounced",
        suppressed: false,
        consentStatus: "opted_in",
      },
      incomingStatus: "subscribed",
      incomingConsent: "opted_in",
    });

    expect(result.status).toBe("bounced");
    expect(result.reactivated).toBe(false);
  });

  it("allows normal updates for active subscribers", () => {
    const result = mergeImportStatus({
      existing: {
        status: "subscribed",
        suppressed: false,
        consentStatus: "opted_in",
      },
      incomingStatus: "subscribed",
      incomingConsent: "opted_in",
    });

    expect(result.status).toBe("subscribed");
    expect(result.consentStatus).toBe("opted_in");
  });

  it("defaults new contacts to pending consent when unspecified", () => {
    const result = mergeImportStatus({
      existing: null,
      incomingConsent: undefined,
    });
    expect(result.consentStatus).toBe("pending");
    expect(result.status).toBe("subscribed");
  });
});
