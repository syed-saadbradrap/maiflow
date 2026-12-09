"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Code2,
  Download,
  Monitor,
  Redo2,
  Save,
  Send,
  Smartphone,
  Undo2,
  Upload,
  Wand2,
} from "lucide-react";

import { BlockPalette } from "@/components/email-designer/block-palette";
import { DesignerCanvas } from "@/components/email-designer/designer-canvas";
import { PropertiesPanel } from "@/components/email-designer/properties-panel";
import { useEmailDesigner } from "@/components/email-designer/use-email-designer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  listAssetsAction,
  sendDesignTestEmailAction,
} from "@/server/actions/templates";

type EmailDesignerProps = {
  title: string;
  backHref: string;
  initialDocument?: unknown;
  initialSubject?: string | null;
  initialPreviewText?: string | null;
  onSave: (payload: {
    editorJson: unknown;
    htmlContent: string;
    textContent: string;
    subject?: string | null;
    previewText?: string | null;
  }) => Promise<{ ok: boolean; message?: string }>;
};

export function EmailDesigner({
  title,
  backHref,
  initialDocument,
  initialSubject,
  initialPreviewText,
  onSave,
}: EmailDesignerProps) {
  const designer = useEmailDesigner({
    initialDocument,
    initialSubject,
    initialPreviewText,
    onSave,
  });
  const [assets, setAssets] = useState<Array<{ id: string; url: string; fileName: string }>>([]);
  const [testOpen, setTestOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [importHtml, setImportHtml] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    void (async () => {
      const result = await listAssetsAction();
      if (result.ok) {
        setAssets(
          result.data.map((asset) => ({
            id: asset.id,
            url: asset.url,
            fileName: asset.fileName,
          })),
        );
      }
    })();
  }, []);

  async function uploadFile(file: File) {
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/assets/upload", { method: "POST", body: form });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      toast.error(payload?.error?.message || "Upload failed");
      return;
    }
    setAssets((prev) => [
      { id: payload.data.id, url: payload.data.url, fileName: payload.data.fileName },
      ...prev,
    ]);
    designer.updateSelected((block) => {
      if (block.type === "image" || block.type === "logo") {
        return { ...block, src: payload.data.url, alt: payload.data.fileName };
      }
      if (block.type === "video") {
        return { ...block, thumbnailUrl: payload.data.url };
      }
      if (block.type === "product") {
        return { ...block, imageUrl: payload.data.url };
      }
      return block;
    });
    toast.success("Image uploaded");
  }

  function exportHtml() {
    const blob = new Blob([designer.htmlContent], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "email.html";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link href={backHref}>Back</Link>
            </Button>
            <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {designer.dirty
              ? "Unsaved changes · autosave enabled"
              : designer.lastSavedAt
                ? `Saved ${designer.lastSavedAt.toLocaleTimeString()}`
                : "Ready"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={!designer.canUndo} onClick={designer.undo}>
            <Undo2 className="mr-1 h-4 w-4" />
            Undo
          </Button>
          <Button variant="outline" size="sm" disabled={!designer.canRedo} onClick={designer.redo}>
            <Redo2 className="mr-1 h-4 w-4" />
            Redo
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => designer.setPreviewMode("desktop")}
          >
            <Monitor className="mr-1 h-4 w-4" />
            Desktop
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => designer.setPreviewMode("mobile")}
          >
            <Smartphone className="mr-1 h-4 w-4" />
            Mobile
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => designer.setShowHtml(!designer.showHtml)}
          >
            <Code2 className="mr-1 h-4 w-4" />
            HTML
          </Button>
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="mr-1 h-4 w-4" />
            Import
          </Button>
          <Button variant="outline" size="sm" onClick={exportHtml}>
            <Download className="mr-1 h-4 w-4" />
            Export
          </Button>
          <Button variant="outline" size="sm" onClick={() => setTestOpen(true)}>
            <Send className="mr-1 h-4 w-4" />
            Test email
          </Button>
          <Button
            size="sm"
            disabled={designer.saving || pending}
            onClick={() =>
              startTransition(async () => {
                const result = await designer.save();
                if (result.ok) toast.success("Design saved");
                else toast.error(result.message ?? "Save failed");
              })
            }
          >
            <Save className="mr-1 h-4 w-4" />
            Save draft
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Subject</Label>
          <Input
            value={designer.subject}
            onChange={(e) => designer.setSubject(e.target.value)}
            placeholder="Email subject"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Preview text</Label>
          <Input
            value={designer.previewText}
            onChange={(e) => designer.setPreviewText(e.target.value)}
            placeholder="Inbox preview text"
          />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)_280px]">
        <aside className="rounded-xl border border-slate-200 bg-white p-3">
          <BlockPalette onAdd={(type) => designer.addBlock(type)} />
        </aside>

        <main className="space-y-3">
          {designer.isSingleHtmlBlock ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-amber-950">
                    This design is one HTML block and is hard to edit visually.
                  </p>
                  <p className="mt-0.5 text-xs text-amber-900/80">
                    Convert it into editable blocks, or start a fresh visual layout (heading, text,
                    button, footer).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const ok = designer.convertSingleHtmlBlockToVisual();
                      if (ok) toast.success("Converted to visual blocks");
                      else toast.message("Could not split this HTML — use Start visual design");
                    }}
                  >
                    <Wand2 className="mr-1.5 h-4 w-4" />
                    Convert to visual blocks
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      designer.startFreshVisualDesign();
                      toast.success("Fresh visual layout ready — edit blocks on the right");
                    }}
                  >
                    Start visual design
                  </Button>
                </div>
              </div>
            ) : null}
          <DesignerCanvas
            document={designer.document}
            selectedBlockId={designer.selectedBlockId}
            previewMode={designer.previewMode}
            onSelect={designer.setSelectedBlockId}
            onReorder={designer.reorder}
            onDuplicate={designer.duplicateSelected}
            onDelete={designer.removeSelected}
            onDropBlockType={(type) => designer.addBlock(type)}
          />
          {designer.showHtml ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Generated email-safe HTML
              </div>
              <Textarea className="min-h-[240px] font-mono text-[11px]" value={designer.htmlContent} readOnly />
              <div className="mt-3 overflow-hidden rounded border border-slate-200">
                <iframe
                  title="HTML preview"
                  className="h-[480px] w-full bg-white"
                  srcDoc={designer.htmlContent}
                />
              </div>
            </div>
          ) : null}
        </main>

        <aside className="rounded-xl border border-slate-200 bg-white p-3">
          <PropertiesPanel
            block={designer.selectedBlock}
            settings={designer.document.settings}
            assets={assets}
            onUpdateBlock={designer.updateSelected}
            onUpdateSettings={designer.updateSettings}
            onUpload={uploadFile}
          />
        </aside>
      </div>

      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send test email</DialogTitle>
            <DialogDescription>
              Uses the development provider by default. Live SMTP/SES requires ENABLE_EMAIL_SENDING.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Recipient</Label>
            <Input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await sendDesignTestEmailAction({
                    toEmail: testEmail,
                    subject: designer.subject || "Test email",
                    htmlContent: designer.htmlContent,
                  });
                  if (!result.ok) {
                    toast.error(result.message ?? "Test send failed");
                    return;
                  }
                  toast.success("Test email queued/sent via configured provider");
                  setTestOpen(false);
                })
              }
            >
              Send test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import HTML</DialogTitle>
            <DialogDescription>
              Parses headings, paragraphs, images, and buttons into editable blocks. Remaining markup
              stays in an HTML block.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            className="min-h-[240px] font-mono text-xs"
            value={importHtml}
            onChange={(e) => setImportHtml(e.target.value)}
            placeholder="Paste email HTML"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                designer.importHtml(importHtml);
                setImportOpen(false);
                toast.success("HTML imported");
              }}
            >
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
