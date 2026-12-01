export type LandingBlockType =
  | "heading"
  | "text"
  | "image"
  | "button"
  | "signup_form"
  | "columns"
  | "testimonials"
  | "features"
  | "divider"
  | "footer";

export type LandingBlockBase = {
  id: string;
  type: LandingBlockType;
};

export type HeadingBlock = LandingBlockBase & {
  type: "heading";
  content: string;
  level: 1 | 2 | 3;
  align: "left" | "center" | "right";
};

export type TextBlock = LandingBlockBase & {
  type: "text";
  content: string;
  align: "left" | "center" | "right";
};

export type ImageBlock = LandingBlockBase & {
  type: "image";
  src: string;
  alt: string;
  width?: number;
};

export type ButtonBlock = LandingBlockBase & {
  type: "button";
  label: string;
  href: string;
  align: "left" | "center" | "right";
  backgroundColor: string;
  textColor: string;
};

export type SignupFormBlock = LandingBlockBase & {
  type: "signup_form";
  formId: string | null;
  heading?: string;
};

export type ColumnsBlock = LandingBlockBase & {
  type: "columns";
  left: string;
  right: string;
};

export type TestimonialsBlock = LandingBlockBase & {
  type: "testimonials";
  items: Array<{ quote: string; author: string }>;
};

export type FeaturesBlock = LandingBlockBase & {
  type: "features";
  items: Array<{ title: string; description: string }>;
};

export type DividerBlock = LandingBlockBase & {
  type: "divider";
  color: string;
};

export type FooterBlock = LandingBlockBase & {
  type: "footer";
  content: string;
};

export type LandingBlock =
  | HeadingBlock
  | TextBlock
  | ImageBlock
  | ButtonBlock
  | SignupFormBlock
  | ColumnsBlock
  | TestimonialsBlock
  | FeaturesBlock
  | DividerBlock
  | FooterBlock;

export type LandingPageDocument = {
  version: 1;
  settings: {
    backgroundColor: string;
    textColor: string;
    maxWidth: number;
    fontFamily: string;
  };
  blocks: LandingBlock[];
};

export const DEFAULT_LANDING_SETTINGS: LandingPageDocument["settings"] = {
  backgroundColor: "#f8fafc",
  textColor: "#0f172a",
  maxWidth: 880,
  fontFamily: "Georgia, 'Times New Roman', serif",
};
