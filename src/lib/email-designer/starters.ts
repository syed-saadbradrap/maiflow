import { createBlock, createEmptyDocument } from "@/lib/email-designer/document";
import type {
  ButtonBlock,
  EmailBlock,
  EmailDocument,
  HeadingBlock,
  TextBlock,
} from "@/lib/email-designer/types";
import type { EmailTemplateCategory } from "@prisma/client";

export type StarterTemplate = {
  key: string;
  name: string;
  description: string;
  category: EmailTemplateCategory;
  subject: string;
  previewText: string;
  document: EmailDocument;
};

function withBlocks(blocks: EmailBlock[], preheader?: string): EmailDocument {
  const doc = createEmptyDocument({ preheader });
  doc.blocks = blocks;
  return doc;
}

function heading(content: string, level: 1 | 2 | 3 = 2): HeadingBlock {
  const block = createBlock("heading") as HeadingBlock;
  block.content = content;
  block.level = level;
  return block;
}

function text(content: string): TextBlock {
  const block = createBlock("text") as TextBlock;
  block.content = content;
  return block;
}

function button(label: string, href: string): ButtonBlock {
  const block = createBlock("button") as ButtonBlock;
  block.label = label;
  block.href = href;
  return block;
}

export function getStarterTemplates(): StarterTemplate[] {
  return [
    {
      key: "newsletter",
      name: "Monthly Newsletter",
      description: "Logo, headline, story, and CTA for recurring updates.",
      category: "newsletter",
      subject: "Your monthly update from {{company|us}}",
      previewText: "Highlights, news, and a quick CTA",
      document: withBlocks(
        [
          createBlock("logo"),
          heading("What's new this month"),
          text("Hi {{first_name|there}}, here are the highlights we think you'll care about."),
          createBlock("divider"),
          heading("Top story", 3),
          text("Share a short update, announcement, or insight for your subscribers."),
          button("Read more", "https://example.com/blog"),
          createBlock("social"),
          createBlock("footer"),
        ],
        "This month's highlights",
      ),
    },
    {
      key: "promotional",
      name: "Promotional Offer",
      description: "Bold offer with product card and shop CTA.",
      category: "promotional",
      subject: "Limited offer for {{first_name|you}}",
      previewText: "Save today on featured products",
      document: withBlocks(
        [
          createBlock("logo"),
          heading("Limited-time offer"),
          text("Enjoy an exclusive deal curated for our community."),
          createBlock("product"),
          button("Shop the sale", "https://example.com/sale"),
          createBlock("footer"),
        ],
        "Exclusive savings inside",
      ),
    },
    {
      key: "welcome",
      name: "Welcome Email",
      description: "Friendly onboarding message for new subscribers.",
      category: "welcome",
      subject: "Welcome aboard, {{first_name|friend}}",
      previewText: "Thanks for joining us",
      document: withBlocks(
        [
          createBlock("logo"),
          heading("Welcome to the community"),
          text(
            "Thanks for signing up, {{first_name|there}}. Here's what you can expect next.",
          ),
          button("Get started", "https://example.com/start"),
          createBlock("spacer"),
          createBlock("footer"),
        ],
        "Glad you're here",
      ),
    },
    {
      key: "announcement",
      name: "Product Announcement",
      description: "Announce a launch with supporting copy and CTA.",
      category: "announcement",
      subject: "Introducing something new",
      previewText: "A big update just landed",
      document: withBlocks(
        [
          createBlock("logo"),
          heading("We've launched something new"),
          text("Today we're announcing a feature designed to help you move faster."),
          createBlock("columns2"),
          button("See what's new", "https://example.com/launch"),
          createBlock("footer"),
        ],
        "Big news inside",
      ),
    },
    {
      key: "simple",
      name: "Simple Text",
      description: "Minimal text-first layout for straightforward messages.",
      category: "simple",
      subject: "A quick note",
      previewText: "Short and clear",
      document: withBlocks(
        [
          heading("A quick note"),
          text(
            "Hi {{first_name|there}}, just a short update from the team. Reply anytime if you have questions.",
          ),
          createBlock("footer"),
        ],
        "A short update",
      ),
    },
  ];
}
