"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Monitor, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import {
  createEmptyLandingDocument,
  createLandingBlock,
  isLandingPageDocument,
  moveLandingBlock,
} from "@/lib/landing-pages/document";
import { LandingPageView } from "@/lib/landing-pages/render";
import type { LandingBlockType, LandingPageDocument } from "@/lib/landing-pages/types";
import { isSignupFormDocument } from "@/lib/signup-forms/document";
import type { SignupFormDocument } from "@/lib/signup-forms/types";
import {
  publishLandingPageAction,
  unpublishLandingPageAction,
  updateLandingPageAction,
} from "@/server/actions/landing-pages";

type FormOption = { id: string; name: string; status: string; formJson: unknown };

export function LandingPageBuilder(props: {
  pageId: string;
  name: string;
  slug: string;
  status: string;
  seoTitle: string | null;
  metaDescription: string | null;
  ogImage: string | null;
  signupFormId: string | null;
  initialDocument: unknown;
  forms: FormOption[];
  orgSlug: string;
}) {
  const [name, setName] = useState(props.name);
  const [slug, setSlug] = useState(props.slug);
  const [status, setStatus] = useState(props.status);
  const [seoTitle, setSeoTitle] = useState(props.seoTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(props.metaDescription ?? "");
  const [ogImage, setOgImage] = useState(props.ogImage ?? "");
  const [signupFormId, setSignupFormId] = useState(props.signupFormId);
  const [doc, setDoc] = useState<LandingPageDocument>(
    isLandingPageDocument(props.initialDocument)
      ? props.initialDocument
      : createEmptyLandingDocument(),
  );
  const [selectedId, setSelectedId] = useState<string | null>(doc.blocks[0]?.id ?? null);
  const [mobile, setMobile] = useState(false);
  const [pending, startTransition] = useTransition();

  const selected = doc.blocks.find((block) => block.id === selectedId) ?? null;
  const selectedForm = useMemo(
    () => props.forms.find((form) => form.id === signupFormId) ?? null,
    [props.forms, signupFormId],
  );
  const formDocument: SignupFormDocument | null =
    selectedForm && isSignupFormDocument(selectedForm.formJson) ? selectedForm.formJson : null;

  function save(publish = false) {
    startTransition(async () => {
      const result = await updateLandingPageAction(props.pageId, {
        name,
        slug,
        pageJson: doc,
        seoTitle,
        metaDescription,
        ogImage,
        signupFormId,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Save failed");
        return;
      }
      if (publish) {
        const published = await publishLandingPageAction(props.pageId);
        if (!published.ok) {
          toast.error(published.message ?? "Publish failed");
          return;
        }
        setStatus("published");
        toast.success("Saved and published");
      } else {
        toast.success("Draft saved");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/landing-pages">Back</Link>
          </Button>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-9 max-w-sm font-semibold" />
          <Input value={slug} onChange={(e) => setSlug(e.target.value)} className="h-9 max-w-[180px]" placeholder="slug" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setMobile(false)}>
            <Monitor className="mr-1 h-4 w-4" /> Desktop
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMobile(true)}>
            <Smartphone className="mr-1 h-4 w-4" /> Mobile
          </Button>
          {status === "published" ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/p/${props.orgSlug}/${slug}`} target="_blank">
                View live
              </Link>
            </Button>
          ) : null}
          <Button variant="outline" disabled={pending} onClick={() => save(false)}>
            Save draft
          </Button>
          <Button disabled={pending} onClick={() => save(true)}>
            Save &amp; publish
          </Button>
          {status === "published" ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await unpublishLandingPageAction(props.pageId);
                  if (!result.ok) toast.error(result.message ?? "Unpublish failed");
                  else {
                    setStatus("draft");
                    toast.success("Unpublished");
                  }
                })
              }
            >
              Unpublish
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_300px]">
        <aside className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Blocks</div>
          <div className="flex flex-wrap gap-1">
            {(
              [
                "heading",
                "text",
                "image",
                "button",
                "signup_form",
                "columns",
                "testimonials",
                "features",
                "divider",
                "footer",
              ] as LandingBlockType[]
            ).map((type) => (
              <Button
                key={type}
                size="sm"
                variant="outline"
                onClick={() => {
                  const block = createLandingBlock(type);
                  setDoc((prev) => ({ ...prev, blocks: [...prev.blocks, block] }));
                  setSelectedId(block.id);
                }}
              >
                {type.replace("_", " ")}
              </Button>
            ))}
          </div>
          <div className="space-y-1">
            {doc.blocks.map((block, index) => (
              <div
                key={block.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(block.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(block.id);
                  }
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-md border px-2 py-1.5 text-left text-sm ${
                  selectedId === block.id ? "border-emerald-400 bg-emerald-50" : "border-slate-200"
                }`}
              >
                <span>{block.type}</span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    className="text-xs text-slate-500"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDoc((prev) => ({
                        ...prev,
                        blocks: moveLandingBlock(prev.blocks, index, Math.max(0, index - 1)),
                      }));
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="text-xs text-slate-500"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDoc((prev) => ({
                        ...prev,
                        blocks: moveLandingBlock(
                          prev.blocks,
                          index,
                          Math.min(prev.blocks.length - 1, index + 1),
                        ),
                      }));
                    }}
                  >
                    ↓
                  </button>
                </span>
              </div>
            ))}
          </div>
        </aside>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <LandingPageView
            document={doc}
            formDocument={formDocument}
            formId={signupFormId}
            mobile={mobile}
          />
        </section>

        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-3">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase text-slate-500">SEO</div>
            <Input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} placeholder="SEO title" />
            <Textarea
              value={metaDescription}
              onChange={(e) => setMetaDescription(e.target.value)}
              placeholder="Meta description"
            />
            <Input value={ogImage} onChange={(e) => setOgImage(e.target.value)} placeholder="Social image URL" />
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <Label>Signup form</Label>
            <Select
              value={signupFormId ?? "none"}
              onValueChange={(value) => setSignupFormId(value === "none" ? null : value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select form" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {props.forms.map((form) => (
                  <SelectItem key={form.id} value={form.id}>
                    {form.name} ({form.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selected ? (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="text-xs font-semibold uppercase text-slate-500">{selected.type}</div>
              {"content" in selected ? (
                <Textarea
                  value={String(selected.content)}
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      blocks: prev.blocks.map((block) =>
                        block.id === selected.id ? { ...block, content: e.target.value } : block,
                      ),
                    }))
                  }
                />
              ) : null}
              {"label" in selected ? (
                <Input
                  value={String(selected.label)}
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      blocks: prev.blocks.map((block) =>
                        block.id === selected.id ? { ...block, label: e.target.value } : block,
                      ),
                    }))
                  }
                />
              ) : null}
              {"href" in selected ? (
                <Input
                  value={String(selected.href)}
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      blocks: prev.blocks.map((block) =>
                        block.id === selected.id ? { ...block, href: e.target.value } : block,
                      ),
                    }))
                  }
                />
              ) : null}
              {"src" in selected ? (
                <Input
                  value={String(selected.src)}
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      blocks: prev.blocks.map((block) =>
                        block.id === selected.id ? { ...block, src: e.target.value } : block,
                      ),
                    }))
                  }
                  placeholder="Image URL"
                />
              ) : null}
              {"heading" in selected ? (
                <Input
                  value={String(selected.heading ?? "")}
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      blocks: prev.blocks.map((block) =>
                        block.id === selected.id ? { ...block, heading: e.target.value } : block,
                      ),
                    }))
                  }
                  placeholder="Form heading"
                />
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDoc((prev) => ({
                    ...prev,
                    blocks: prev.blocks.filter((block) => block.id !== selected.id),
                  }));
                  setSelectedId(null);
                }}
              >
                Remove block
              </Button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
