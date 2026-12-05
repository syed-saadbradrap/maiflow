import { describe, expect, it } from "vitest";
import { detectImageMimeFromMagic } from "@/lib/security/image-magic";
import { sanitizePreviewHtml, sanitizeRichTextHtml } from "@/lib/security/html-sanitize";

describe("html sanitize", () => {
  it("strips script tags from preview html", () => {
    const dirty = '<p>Hello</p><script>alert(1)</script><img src=x onerror="alert(2)">';
    const clean = sanitizePreviewHtml(dirty);
    expect(clean).toContain("Hello");
    expect(clean.toLowerCase()).not.toContain("<script");
    expect(clean.toLowerCase()).not.toContain("onerror");
  });

  it("keeps safe rich text tags", () => {
    const clean = sanitizeRichTextHtml('<p>Hi <strong>there</strong></p><a href="https://example.com">x</a>');
    expect(clean).toContain("<strong>");
    expect(clean).toContain("https://example.com");
  });
});

describe("image magic bytes", () => {
  it("detects png", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectImageMimeFromMagic(png).mimeType).toBe("image/png");
  });

  it("detects jpeg", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    expect(detectImageMimeFromMagic(jpeg).mimeType).toBe("image/jpeg");
  });

  it("rejects non-image bytes", () => {
    expect(() => detectImageMimeFromMagic(Buffer.from("not-an-image"))).toThrow(/not a valid/i);
  });
});
