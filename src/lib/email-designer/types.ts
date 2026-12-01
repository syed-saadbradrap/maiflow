export type BlockType =
  | "heading"
  | "text"
  | "image"
  | "button"
  | "divider"
  | "spacer"
  | "columns2"
  | "columns3"
  | "social"
  | "logo"
  | "footer"
  | "html"
  | "video"
  | "product";

export type TextAlign = "left" | "center" | "right";

export type BlockStyle = {
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  lineHeight?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  marginTop?: number;
  marginBottom?: number;
  align?: TextAlign;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  width?: number | string;
};

export type SocialNetwork = {
  network: "facebook" | "twitter" | "instagram" | "linkedin" | "youtube" | "tiktok";
  url: string;
};

export type BaseBlock = {
  id: string;
  type: BlockType;
  style?: BlockStyle;
};

export type HeadingBlock = BaseBlock & {
  type: "heading";
  content: string;
  level: 1 | 2 | 3;
};

export type TextBlock = BaseBlock & {
  type: "text";
  content: string;
};

export type ImageBlock = BaseBlock & {
  type: "image";
  src: string;
  alt: string;
  href?: string;
  width?: number;
};

export type ButtonBlock = BaseBlock & {
  type: "button";
  label: string;
  href: string;
  buttonColor?: string;
  textColor?: string;
  fullWidth?: boolean;
};

export type DividerBlock = BaseBlock & {
  type: "divider";
  color?: string;
  thickness?: number;
};

export type SpacerBlock = BaseBlock & {
  type: "spacer";
  height: number;
};

export type ColumnChild = HeadingBlock | TextBlock | ImageBlock | ButtonBlock | SpacerBlock | HtmlBlock;

export type Columns2Block = BaseBlock & {
  type: "columns2";
  left: ColumnChild[];
  right: ColumnChild[];
  gap?: number;
};

export type Columns3Block = BaseBlock & {
  type: "columns3";
  left: ColumnChild[];
  center: ColumnChild[];
  right: ColumnChild[];
  gap?: number;
};

export type SocialBlock = BaseBlock & {
  type: "social";
  links: SocialNetwork[];
  iconSize?: number;
};

export type LogoBlock = BaseBlock & {
  type: "logo";
  src: string;
  alt: string;
  href?: string;
  width?: number;
};

export type FooterBlock = BaseBlock & {
  type: "footer";
  companyName: string;
  address: string;
  showUnsubscribe: boolean;
};

export type HtmlBlock = BaseBlock & {
  type: "html";
  content: string;
};

export type VideoBlock = BaseBlock & {
  type: "video";
  thumbnailUrl: string;
  videoUrl: string;
  alt?: string;
  width?: number;
};

export type ProductBlock = BaseBlock & {
  type: "product";
  imageUrl: string;
  title: string;
  description: string;
  price: string;
  buttonLabel: string;
  buttonUrl: string;
};

export type EmailBlock =
  | HeadingBlock
  | TextBlock
  | ImageBlock
  | ButtonBlock
  | DividerBlock
  | SpacerBlock
  | Columns2Block
  | Columns3Block
  | SocialBlock
  | LogoBlock
  | FooterBlock
  | HtmlBlock
  | VideoBlock
  | ProductBlock;

export type EmailDocumentSettings = {
  contentWidth: number;
  backgroundColor: string;
  contentBackgroundColor: string;
  fontFamily: string;
  textColor: string;
  linkColor: string;
  preheader?: string;
};

export type EmailDocument = {
  version: 1;
  settings: EmailDocumentSettings;
  blocks: EmailBlock[];
};

export const DEFAULT_EMAIL_SETTINGS: EmailDocumentSettings = {
  contentWidth: 600,
  backgroundColor: "#f4f4f5",
  contentBackgroundColor: "#ffffff",
  fontFamily: "Arial, Helvetica, sans-serif",
  textColor: "#0f172a",
  linkColor: "#059669",
  preheader: "",
};

export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: "Heading",
  text: "Text paragraph",
  image: "Image",
  button: "Button",
  divider: "Divider",
  spacer: "Spacer",
  columns2: "Two-column layout",
  columns3: "Three-column layout",
  social: "Social icons",
  logo: "Logo",
  footer: "Footer",
  html: "HTML block",
  video: "Video thumbnail",
  product: "Product block",
};
