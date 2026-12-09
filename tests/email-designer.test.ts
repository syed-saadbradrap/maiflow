import { describe, expect, it } from "vitest";
import {
  createBlock,
  createEmptyDocument,
  duplicateBlock,
  moveBlock,
  documentToPlainText,
} from "../src/lib/email-designer/document";
import { renderEmailHtml, importHtmlToDocument } from "../src/lib/email-designer/render";
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from "../src/lib/email-designer/history";
import { getStarterTemplates } from "../src/lib/email-designer/starters";
import { templateInputSchema } from "../src/lib/validations/email-designer";

describe("email document helpers", () => {
  it("creates blocks and duplicates with new ids", () => {
    const heading = createBlock("heading");
    const copy = duplicateBlock(heading);
    expect(copy.id).not.toBe(heading.id);
    expect(copy.type).toBe("heading");
  });

  it("reorders blocks", () => {
    const a = createBlock("text");
    const b = createBlock("button");
    const moved = moveBlock([a, b], 0, 1);
    expect(moved[0]?.id).toBe(b.id);
    expect(moved[1]?.id).toBe(a.id);
  });
});

describe("email-safe HTML renderer", () => {
  it("renders table-based HTML without script tags", () => {
    const doc = createEmptyDocument({ preheader: "Hello preview" });
    const heading = createBlock("heading");
    if (heading.type === "heading") heading.content = "Welcome {{first_name}}";
    const cta = createBlock("button");
    if (cta.type === "button") {
      cta.label = "Open";
      cta.href = "https://example.com";
    }
    doc.blocks = [heading, cta, createBlock("footer")];
    const html = renderEmailHtml(doc);
    expect(html).toContain("<table");
    expect(html).toContain("Welcome {{first_name}}");
    expect(html).not.toContain("<script");
    expect(html).toContain("Unsubscribe");
    expect(documentToPlainText(doc)).toContain("Welcome {{first_name}}");
  });

  it("imports simple HTML into editable blocks", () => {
    const doc = importHtmlToDocument(
      `<p>Hi {{first_name|there}},</p>\n<p>Thanks for reading.</p>`,
    );
    expect(doc.blocks.length).toBeGreaterThan(1);
    expect(doc.blocks.every((block) => block.type === "text")).toBe(true);
    expect(doc.blocks[0]?.type === "text" ? doc.blocks[0].content : "").toContain(
      "{{first_name|there}}",
    );
  });

  it("falls back to a single html block for unrecognized markup", () => {
    const doc = importHtmlToDocument("<table><tr><td>Cell</td></tr></table>");
    expect(doc.blocks).toHaveLength(1);
    expect(doc.blocks[0]?.type).toBe("html");
  });
});

describe("undo/redo history", () => {
  it("supports undo and redo", () => {
    const first = createEmptyDocument();
    let history = createHistory(first);
    const second = { ...first, blocks: [createBlock("text")] };
    history = pushHistory(history, second);
    expect(history.present.blocks).toHaveLength(1);
    history = undoHistory(history);
    expect(history.present.blocks).toHaveLength(0);
    history = redoHistory(history);
    expect(history.present.blocks).toHaveLength(1);
  });
});

describe("starter templates", () => {
  it("provides gallery categories", () => {
    const starters = getStarterTemplates();
    expect(starters.map((item) => item.category)).toEqual(
      expect.arrayContaining(["newsletter", "promotional", "welcome", "announcement", "simple"]),
    );
    for (const starter of starters) {
      expect(renderEmailHtml(starter.document)).toContain("<table");
    }
  });
});

describe("template validation", () => {
  it("accepts template payloads", () => {
    const parsed = templateInputSchema.safeParse({
      name: "Welcome",
      category: "welcome",
      editorJson: createEmptyDocument(),
      htmlContent: "<p>Hi</p>",
    });
    expect(parsed.success).toBe(true);
  });
});
