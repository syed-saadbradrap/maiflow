import { describe, expect, it } from "vitest";
import {
  convertMailchimpMergeTags,
  extractTitle,
  nameFromFileName,
  parseHtmlTemplate,
  rewriteRelativeImageUrls,
  stripMailchimpEditorAttrs,
  uniqueTemplateName,
} from "@/lib/email-designer/mailchimp-import";

describe("mailchimp template import helpers", () => {
  it("converts common Mailchimp merge tags", () => {
    const html = convertMailchimpMergeTags(
      "<p>Hi *|FNAME|*, email *|EMAIL|* — unsub *|UNSUB|*</p>",
    );
    expect(html).toContain("{{first_name}}");
    expect(html).toContain("{{email}}");
    expect(html).toContain("{{unsubscribe_url}}");
  });

  it("strips Mailchimp editor attributes", () => {
    const html = stripMailchimpEditorAttrs(
      '<div mc:edit="body" data-mc-id="1"><p>Hello</p></div>',
    );
    expect(html).toBe("<div><p>Hello</p></div>");
  });

  it("parses title and wraps fragments", () => {
    const parsed = parseHtmlTemplate({
      key: "welcome.html",
      fileName: "welcome.html",
      html: "<title>Spring Sale</title><div mc:edit='main'><p>Hi *|FNAME|*</p></div>",
    });
    expect(parsed.name).toBe("Spring Sale");
    expect(parsed.subject).toBe("Spring Sale");
    expect(parsed.html).toContain("{{first_name}}");
    expect(parsed.html).toContain("<html>");
  });

  it("rewrites relative image urls from a ZIP layout", () => {
    const html = rewriteRelativeImageUrls(
      '<img src="images/hero.png" /><td background="./images/bg.jpg"></td>',
      "campaign/index.html",
      new Map([
        ["campaign/images/hero.png", "https://cdn.example/hero.png"],
        ["campaign/images/bg.jpg", "https://cdn.example/bg.jpg"],
      ]),
    );
    expect(html).toContain("https://cdn.example/hero.png");
    expect(html).toContain("https://cdn.example/bg.jpg");
  });

  it("builds unique names and readable filenames", () => {
    expect(nameFromFileName("my_cool-template.html")).toBe("my cool template");
    const used = new Set<string>();
    expect(uniqueTemplateName("Newsletter", used)).toBe("Newsletter");
    expect(uniqueTemplateName("Newsletter", used)).toBe("Newsletter (2)");
    expect(extractTitle("<title>  Hello  World </title>")).toBe("Hello World");
  });
});
