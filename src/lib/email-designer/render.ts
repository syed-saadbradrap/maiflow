import type {
  BlockStyle,
  ColumnChild,
  EmailBlock,
  EmailDocument,
  SocialNetwork,
} from "@/lib/email-designer/types";

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function px(value?: number, fallback = 0) {
  return `${value ?? fallback}px`;
}

function styleAttrs(style?: BlockStyle, extra: Record<string, string | number | undefined> = {}) {
  const map: Record<string, string | number | undefined> = {
    "background-color": style?.backgroundColor,
    color: style?.textColor,
    "font-family": style?.fontFamily,
    "font-size": style?.fontSize ? px(style.fontSize) : undefined,
    "font-weight": style?.fontWeight,
    "line-height": style?.lineHeight,
    "padding-top": style?.paddingTop !== undefined ? px(style.paddingTop) : undefined,
    "padding-right": style?.paddingRight !== undefined ? px(style.paddingRight) : undefined,
    "padding-bottom": style?.paddingBottom !== undefined ? px(style.paddingBottom) : undefined,
    "padding-left": style?.paddingLeft !== undefined ? px(style.paddingLeft) : undefined,
    "margin-top": style?.marginTop !== undefined ? px(style.marginTop) : undefined,
    "margin-bottom": style?.marginBottom !== undefined ? px(style.marginBottom) : undefined,
    "text-align": style?.align,
    "border-color": style?.borderColor,
    "border-width": style?.borderWidth !== undefined ? px(style.borderWidth) : undefined,
    "border-style": style?.borderWidth ? "solid" : undefined,
    "border-radius": style?.borderRadius !== undefined ? px(style.borderRadius) : undefined,
    ...extra,
  };

  return Object.entries(map)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}:${value}`)
    .join(";");
}

function socialIconUrl(network: SocialNetwork["network"]) {
  const icons: Record<SocialNetwork["network"], string> = {
    facebook: "https://cdn.simpleicons.org/facebook/1877F2",
    twitter: "https://cdn.simpleicons.org/x/000000",
    instagram: "https://cdn.simpleicons.org/instagram/E4405F",
    linkedin: "https://cdn.simpleicons.org/linkedin/0A66C2",
    youtube: "https://cdn.simpleicons.org/youtube/FF0000",
    tiktok: "https://cdn.simpleicons.org/tiktok/000000",
  };
  return icons[network];
}

function renderColumnChild(block: ColumnChild, fontFamily: string, textColor: string): string {
  return renderBlock(block, fontFamily, textColor);
}

function renderBlock(block: EmailBlock, fontFamily: string, textColor: string): string {
  const baseFont = block.style?.fontFamily || fontFamily;
  const baseColor = block.style?.textColor || textColor;

  switch (block.type) {
    case "heading": {
      const tag = `h${block.level}` as const;
      return `<tr><td style="${styleAttrs(block.style, {
        "font-family": baseFont,
        color: baseColor,
        "font-size": px(block.style?.fontSize ?? (block.level === 1 ? 32 : block.level === 2 ? 24 : 20)),
        "font-weight": block.style?.fontWeight ?? "700",
        margin: "0",
      })}"><${tag} style="margin:0;font-size:inherit;font-weight:inherit;color:inherit;font-family:inherit;line-height:1.3;">${esc(block.content)}</${tag}></td></tr>`;
    }
    case "text":
      return `<tr><td style="${styleAttrs(block.style, {
        "font-family": baseFont,
        color: baseColor,
        "font-size": px(block.style?.fontSize ?? 16),
        "line-height": block.style?.lineHeight ?? 1.6,
      })}"><div style="margin:0;">${block.content}</div></td></tr>`;
    case "image": {
      if (!block.src) {
        return `<tr><td style="${styleAttrs(block.style, { color: "#94a3b8", "text-align": block.style?.align ?? "center" })}">[Image]</td></tr>`;
      }
      const img = `<img src="${esc(block.src)}" alt="${esc(block.alt)}" width="${block.width ?? 560}" style="display:block;border:0;outline:none;text-decoration:none;max-width:100%;height:auto;border-radius:${px(block.style?.borderRadius ?? 0)};" />`;
      const content = block.href ? `<a href="${esc(block.href)}" style="text-decoration:none;">${img}</a>` : img;
      return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style)}">${content}</td></tr>`;
    }
    case "button": {
      const align = block.style?.align ?? "center";
      const radius = px(block.style?.borderRadius ?? 6);
      const bg = block.buttonColor || "#059669";
      const color = block.textColor || "#ffffff";
      const widthStyle = block.fullWidth ? "width:100%;" : "";
      return `<tr><td align="${align}" style="${styleAttrs(block.style)}">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${widthStyle}">
          <tr>
            <td align="center" bgcolor="${esc(bg)}" style="background-color:${esc(bg)};border-radius:${radius};">
              <a href="${esc(block.href)}" style="display:inline-block;padding:12px 24px;font-family:${esc(baseFont)};font-size:16px;font-weight:600;color:${esc(color)};text-decoration:none;border-radius:${radius};">${esc(block.label)}</a>
            </td>
          </tr>
        </table>
      </td></tr>`;
    }
    case "divider":
      return `<tr><td style="${styleAttrs(block.style)}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:${block.thickness ?? 1}px solid ${esc(block.color || "#e2e8f0")};font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>`;
    case "spacer":
      return `<tr><td style="height:${px(block.height)};line-height:${px(block.height)};font-size:0;">&nbsp;</td></tr>`;
    case "columns2": {
      const gap = block.gap ?? 16;
      return `<tr><td style="${styleAttrs(block.style)}">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td width="50%" valign="top" style="padding-right:${px(Math.floor(gap / 2))};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${block.left.map((child) => renderColumnChild(child, baseFont, baseColor)).join("")}</table>
            </td>
            <td width="50%" valign="top" style="padding-left:${px(Math.floor(gap / 2))};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${block.right.map((child) => renderColumnChild(child, baseFont, baseColor)).join("")}</table>
            </td>
          </tr>
        </table>
      </td></tr>`;
    }
    case "columns3": {
      const gap = block.gap ?? 12;
      return `<tr><td style="${styleAttrs(block.style)}">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td width="33.33%" valign="top" style="padding-right:${px(Math.floor(gap / 2))};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${block.left.map((child) => renderColumnChild(child, baseFont, baseColor)).join("")}</table>
            </td>
            <td width="33.33%" valign="top" style="padding-left:${px(Math.floor(gap / 2))};padding-right:${px(Math.floor(gap / 2))};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${block.center.map((child) => renderColumnChild(child, baseFont, baseColor)).join("")}</table>
            </td>
            <td width="33.33%" valign="top" style="padding-left:${px(Math.floor(gap / 2))};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${block.right.map((child) => renderColumnChild(child, baseFont, baseColor)).join("")}</table>
            </td>
          </tr>
        </table>
      </td></tr>`;
    }
    case "social": {
      const size = block.iconSize ?? 28;
      const icons = block.links
        .filter((link) => link.url)
        .map(
          (link) =>
            `<a href="${esc(link.url)}" style="display:inline-block;margin:0 6px;text-decoration:none;"><img src="${esc(socialIconUrl(link.network))}" width="${size}" height="${size}" alt="${esc(link.network)}" style="display:block;border:0;" /></a>`,
        )
        .join("");
      return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style)}">${icons || "&nbsp;"}</td></tr>`;
    }
    case "logo": {
      if (!block.src) {
        return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style, { color: "#94a3b8" })}">[Logo]</td></tr>`;
      }
      const img = `<img src="${esc(block.src)}" alt="${esc(block.alt)}" width="${block.width ?? 140}" style="display:block;border:0;max-width:100%;height:auto;" />`;
      const content = block.href ? `<a href="${esc(block.href)}">${img}</a>` : img;
      return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style)}">${content}</td></tr>`;
    }
    case "footer": {
      const unsub = block.showUnsubscribe
        ? `<br/><a href="{{unsubscribe_url}}" style="color:${esc(baseColor)};text-decoration:underline;">Unsubscribe</a>`
        : "";
      return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style, {
        "font-family": baseFont,
        color: baseColor,
        "font-size": px(block.style?.fontSize ?? 12),
        "line-height": 1.5,
      })}">${esc(block.companyName)}<br/>${esc(block.address)}${unsub}</td></tr>`;
    }
    case "html":
      return `<tr><td style="${styleAttrs(block.style)}">${block.content}</td></tr>`;
    case "video": {
      const thumb =
        block.thumbnailUrl ||
        "https://placehold.co/560x315/0f172a/ffffff?text=Watch+Video";
      const img = `<img src="${esc(thumb)}" alt="${esc(block.alt || "Watch video")}" width="${block.width ?? 560}" style="display:block;border:0;max-width:100%;height:auto;" />`;
      return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style)}"><a href="${esc(block.videoUrl)}" style="text-decoration:none;">${img}</a></td></tr>`;
    }
    case "product": {
      const image = block.imageUrl
        ? `<img src="${esc(block.imageUrl)}" alt="${esc(block.title)}" width="240" style="display:block;border:0;max-width:100%;height:auto;margin:0 auto 12px;" />`
        : "";
      return `<tr><td align="${block.style?.align ?? "center"}" style="${styleAttrs(block.style, {
        "font-family": baseFont,
        color: baseColor,
      })}">
        ${image}
        <div style="font-size:18px;font-weight:700;margin:0 0 6px;">${esc(block.title)}</div>
        <div style="font-size:14px;line-height:1.5;margin:0 0 8px;color:#475569;">${esc(block.description)}</div>
        <div style="font-size:16px;font-weight:700;margin:0 0 12px;">${esc(block.price)}</div>
        <a href="${esc(block.buttonUrl)}" style="display:inline-block;background-color:#059669;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600;">${esc(block.buttonLabel)}</a>
      </td></tr>`;
    }
    default: {
      const _exhaustive: never = block;
      return `<!-- unsupported block ${( _exhaustive as EmailBlock).type} -->`;
    }
  }
}

export function renderEmailHtml(document: EmailDocument): string {
  const { settings, blocks } = document;
  const width = settings.contentWidth || 600;
  const preheader = settings.preheader
    ? `<div style="display:none;font-size:1px;color:${esc(settings.backgroundColor)};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${esc(settings.preheader)}</div>`
    : "";

  const rows = blocks
    .map((block) => renderBlock(block, settings.fontFamily, settings.textColor))
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>Email</title>
  <!--[if mso]>
  <style type="text/css">
    table, td { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
</head>
<body style="margin:0;padding:0;background-color:${esc(settings.backgroundColor)};">
  ${preheader}
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${esc(settings.backgroundColor)};">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${width}" style="width:100%;max-width:${width}px;background-color:${esc(settings.contentBackgroundColor)};">
          ${rows || `<tr><td style="padding:40px;text-align:center;color:#94a3b8;font-family:${esc(settings.fontFamily)};">Start designing your email</td></tr>`}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function importHtmlToDocument(html: string): EmailDocument {
  return {
    version: 1,
    settings: {
      contentWidth: 600,
      backgroundColor: "#f4f4f5",
      contentBackgroundColor: "#ffffff",
      fontFamily: "Arial, Helvetica, sans-serif",
      textColor: "#0f172a",
      linkColor: "#059669",
      preheader: "",
    },
    blocks: [
      {
        id: "imported-html",
        type: "html",
        content: html,
        style: { paddingTop: 0, paddingBottom: 0 },
      },
    ],
  };
}
