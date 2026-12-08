"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { EmailBlock, EmailDocument } from "@/lib/email-designer/types";

type AssetOption = { id: string; url: string; fileName: string };

export function PropertiesPanel({
  block,
  settings,
  assets,
  onUpdateBlock,
  onUpdateSettings,
  onUpload,
}: {
  block: EmailBlock | null;
  settings: EmailDocument["settings"];
  assets: AssetOption[];
  onUpdateBlock: (updater: (block: EmailBlock) => EmailBlock) => void;
  onUpdateSettings: (patch: Partial<EmailDocument["settings"]>) => void;
  onUpload: (file: File) => Promise<void>;
}) {
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Email settings
        </h2>
        <Field label="Content width">
          <Input
            type="number"
            value={settings.contentWidth}
            onChange={(e) => onUpdateSettings({ contentWidth: Number(e.target.value) || 600 })}
          />
        </Field>
        <Field label="Page background">
          <Input
            type="color"
            value={settings.backgroundColor}
            onChange={(e) => onUpdateSettings({ backgroundColor: e.target.value })}
          />
        </Field>
        <Field label="Content background">
          <Input
            type="color"
            value={settings.contentBackgroundColor}
            onChange={(e) => onUpdateSettings({ contentBackgroundColor: e.target.value })}
          />
        </Field>
        <Field label="Font family">
          <Select
            value={settings.fontFamily}
            onValueChange={(value) => onUpdateSettings({ fontFamily: value })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Arial, Helvetica, sans-serif">Arial</SelectItem>
              <SelectItem value="Georgia, serif">Georgia</SelectItem>
              <SelectItem value="Tahoma, sans-serif">Tahoma</SelectItem>
              <SelectItem value="'Times New Roman', Times, serif">Times New Roman</SelectItem>
              <SelectItem value="Verdana, sans-serif">Verdana</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Default text color">
          <Input
            type="color"
            value={settings.textColor}
            onChange={(e) => onUpdateSettings({ textColor: e.target.value })}
          />
        </Field>
      </section>

      {!block ? (
        <p className="text-sm text-slate-500">Select a block to edit its content and styles.</p>
      ) : (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Block · {block.type}
          </h2>
          <BlockFields
            block={block}
            assets={assets}
            onUpdateBlock={onUpdateBlock}
            onUpload={onUpload}
          />
          <StyleFields block={block} onUpdateBlock={onUpdateBlock} />
        </section>
      )}
    </div>
  );
}

function BlockFields({
  block,
  assets,
  onUpdateBlock,
  onUpload,
}: {
  block: EmailBlock;
  assets: AssetOption[];
  onUpdateBlock: (updater: (block: EmailBlock) => EmailBlock) => void;
  onUpload: (file: File) => Promise<void>;
}) {
  switch (block.type) {
    case "heading":
      return (
        <>
          <Field label="Text">
            <Input
              value={block.content}
              onChange={(e) => onUpdateBlock((b) => ({ ...b, content: e.target.value } as EmailBlock))}
            />
          </Field>
          <Field label="Level">
            <Select
              value={String(block.level)}
              onValueChange={(value) =>
                onUpdateBlock(
                  (b) =>
                    ({
                      ...b,
                      level: Number(value) as 1 | 2 | 3,
                    }) as EmailBlock,
                )
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">H1</SelectItem>
                <SelectItem value="2">H2</SelectItem>
                <SelectItem value="3">H3</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </>
      );
    case "text":
    case "html":
      return (
        <Field label="Content">
          <Textarea
            className="min-h-[140px] font-mono text-xs"
            value={block.content}
            onChange={(e) => onUpdateBlock((b) => ({ ...b, content: e.target.value } as EmailBlock))}
          />
        </Field>
      );
    case "button":
      return (
        <>
          <Field label="Label">
            <Input
              value={block.label}
              onChange={(e) => onUpdateBlock((b) => ({ ...b, label: e.target.value } as EmailBlock))}
            />
          </Field>
          <Field label="URL">
            <Input
              value={block.href}
              onChange={(e) => onUpdateBlock((b) => ({ ...b, href: e.target.value } as EmailBlock))}
            />
          </Field>
          <Field label="Button color">
            <Input
              type="color"
              value={block.buttonColor || "#059669"}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, buttonColor: e.target.value } as EmailBlock))
              }
            />
          </Field>
          <Field label="Label color">
            <Input
              type="color"
              value={block.textColor || "#ffffff"}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, textColor: e.target.value } as EmailBlock))
              }
            />
          </Field>
        </>
      );
    case "image":
    case "logo":
      return (
        <ImageFields
          src={block.src}
          alt={block.alt}
          width={"width" in block ? block.width : undefined}
          assets={assets}
          onUpload={onUpload}
          onChange={(patch) => onUpdateBlock((b) => ({ ...b, ...patch } as EmailBlock))}
        />
      );
    case "divider":
      return (
        <>
          <Field label="Color">
            <Input
              type="color"
              value={block.color || "#e2e8f0"}
              onChange={(e) => onUpdateBlock((b) => ({ ...b, color: e.target.value } as EmailBlock))}
            />
          </Field>
          <Field label="Thickness">
            <Input
              type="number"
              value={block.thickness ?? 1}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, thickness: Number(e.target.value) } as EmailBlock))
              }
            />
          </Field>
        </>
      );
    case "spacer":
      return (
        <Field label="Height">
          <Input
            type="number"
            value={block.height}
            onChange={(e) =>
              onUpdateBlock((b) => ({ ...b, height: Number(e.target.value) } as EmailBlock))
            }
          />
        </Field>
      );
    case "footer":
      return (
        <>
          <Field label="Company">
            <Input
              value={block.companyName}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, companyName: e.target.value } as EmailBlock))
              }
            />
          </Field>
          <Field label="Address">
            <Textarea
              value={block.address}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, address: e.target.value } as EmailBlock))
              }
            />
          </Field>
        </>
      );
    case "video":
      return (
        <>
          <Field label="Video URL">
            <Input
              value={block.videoUrl}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, videoUrl: e.target.value } as EmailBlock))
              }
            />
          </Field>
          <ImageFields
            src={block.thumbnailUrl}
            alt={block.alt || "Video"}
            width={block.width}
            assets={assets}
            onUpload={onUpload}
            onChange={(patch) =>
              onUpdateBlock(
                (b) =>
                  ({
                    ...b,
                    thumbnailUrl: patch.src ?? (b as Extract<EmailBlock, { type: "video" }>).thumbnailUrl,
                    alt: patch.alt,
                    width: patch.width,
                  }) as EmailBlock,
              )
            }
          />
        </>
      );
    case "product":
      return (
        <>
          <Field label="Title">
            <Input
              value={block.title}
              onChange={(e) => onUpdateBlock((b) => ({ ...b, title: e.target.value } as EmailBlock))}
            />
          </Field>
          <Field label="Description">
            <Textarea
              value={block.description}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, description: e.target.value } as EmailBlock))
              }
            />
          </Field>
          <Field label="Price">
            <Input
              value={block.price}
              onChange={(e) => onUpdateBlock((b) => ({ ...b, price: e.target.value } as EmailBlock))}
            />
          </Field>
          <Field label="Button label">
            <Input
              value={block.buttonLabel}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, buttonLabel: e.target.value } as EmailBlock))
              }
            />
          </Field>
          <Field label="Button URL">
            <Input
              value={block.buttonUrl}
              onChange={(e) =>
                onUpdateBlock((b) => ({ ...b, buttonUrl: e.target.value } as EmailBlock))
              }
            />
          </Field>
          <ImageFields
            src={block.imageUrl}
            alt={block.title}
            assets={assets}
            onUpload={onUpload}
            onChange={(patch) =>
              onUpdateBlock(
                (b) =>
                  ({
                    ...b,
                    imageUrl: patch.src ?? (b as Extract<EmailBlock, { type: "product" }>).imageUrl,
                  }) as EmailBlock,
              )
            }
          />
        </>
      );
    case "social":
      return (
        <div className="space-y-2">
          {block.links.map((link, index) => (
            <Field key={link.network} label={link.network}>
              <Input
                value={link.url}
                onChange={(e) =>
                  onUpdateBlock((b) => {
                    if (b.type !== "social") return b;
                    const links = b.links.map((item, i) =>
                      i === index ? { ...item, url: e.target.value } : item,
                    );
                    return { ...b, links };
                  })
                }
              />
            </Field>
          ))}
        </div>
      );
    default:
      return (
        <p className="text-xs text-slate-500">
          Nested column content can be edited after expanding this block in a future revision. Use
          duplicate/delete and style controls for layout blocks.
        </p>
      );
  }
}

function ImageFields({
  src,
  alt,
  width,
  assets,
  onUpload,
  onChange,
}: {
  src: string;
  alt: string;
  width?: number;
  assets: AssetOption[];
  onUpload: (file: File) => Promise<void>;
  onChange: (patch: { src?: string; alt?: string; width?: number }) => void;
}) {
  return (
    <div className="space-y-3">
      <Field label="Image">
        {src ? (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt || "Selected image"} className="max-h-40 w-full object-contain" />
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500">
            No image yet — upload a file below
          </p>
        )}
      </Field>
      <Field label="Upload image">
        <Input
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUpload(file);
            e.currentTarget.value = "";
          }}
        />
      </Field>
      <Field label="Alt text">
        <Input value={alt} onChange={(e) => onChange({ alt: e.target.value })} />
      </Field>
      {width !== undefined ? (
        <Field label="Width">
          <Input
            type="number"
            value={width}
            onChange={(e) => onChange({ width: Number(e.target.value) })}
          />
        </Field>
      ) : null}
      {assets.length ? (
        <Field label="Or pick from library">
          <div className="grid grid-cols-3 gap-2">
            {assets.slice(0, 9).map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="overflow-hidden rounded border border-slate-200"
                onClick={() => onChange({ src: asset.url, alt: asset.fileName })}
                title={asset.fileName}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.url} alt={asset.fileName} className="h-16 w-full object-cover" />
              </button>
            ))}
          </div>
        </Field>
      ) : null}
    </div>
  );
}

function StyleFields({
  block,
  onUpdateBlock,
}: {
  block: EmailBlock;
  onUpdateBlock: (updater: (block: EmailBlock) => EmailBlock) => void;
}) {
  const style = block.style ?? {};
  function patchStyle(patch: Record<string, string | number | undefined>) {
    onUpdateBlock((b) => ({ ...b, style: { ...b.style, ...patch } }));
  }

  return (
    <div className="space-y-3 border-t border-slate-100 pt-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Styles</h3>
      <Field label="Align">
        <Select
          value={style.align || "left"}
          onValueChange={(value) => patchStyle({ align: value as "left" | "center" | "right" })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="left">Left</SelectItem>
            <SelectItem value="center">Center</SelectItem>
            <SelectItem value="right">Right</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Font size">
          <Input
            type="number"
            value={style.fontSize ?? ""}
            onChange={(e) =>
              patchStyle({ fontSize: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </Field>
        <Field label="Line height">
          <Input
            type="number"
            step="0.1"
            value={style.lineHeight ?? ""}
            onChange={(e) =>
              patchStyle({ lineHeight: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        </Field>
        <Field label="Text color">
          <Input
            type="color"
            value={style.textColor || "#0f172a"}
            onChange={(e) => patchStyle({ textColor: e.target.value })}
          />
        </Field>
        <Field label="Background">
          <Input
            type="color"
            value={style.backgroundColor || "#ffffff"}
            onChange={(e) => patchStyle({ backgroundColor: e.target.value })}
          />
        </Field>
        <Field label="Padding top">
          <Input
            type="number"
            value={style.paddingTop ?? 0}
            onChange={(e) => patchStyle({ paddingTop: Number(e.target.value) })}
          />
        </Field>
        <Field label="Padding bottom">
          <Input
            type="number"
            value={style.paddingBottom ?? 0}
            onChange={(e) => patchStyle({ paddingBottom: Number(e.target.value) })}
          />
        </Field>
        <Field label="Margin top">
          <Input
            type="number"
            value={style.marginTop ?? 0}
            onChange={(e) => patchStyle({ marginTop: Number(e.target.value) })}
          />
        </Field>
        <Field label="Margin bottom">
          <Input
            type="number"
            value={style.marginBottom ?? 0}
            onChange={(e) => patchStyle({ marginBottom: Number(e.target.value) })}
          />
        </Field>
        <Field label="Border width">
          <Input
            type="number"
            value={style.borderWidth ?? 0}
            onChange={(e) => patchStyle({ borderWidth: Number(e.target.value) })}
          />
        </Field>
        <Field label="Border radius">
          <Input
            type="number"
            value={style.borderRadius ?? 0}
            onChange={(e) => patchStyle({ borderRadius: Number(e.target.value) })}
          />
        </Field>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-slate-600">{label}</Label>
      {children}
    </div>
  );
}
