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
import { Checkbox } from "@/components/ui/checkbox";
import {
  createFormField,
  isSignupFormDocument,
  moveFormField,
} from "@/lib/signup-forms/document";
import { SignupFormPreview } from "@/lib/signup-forms/render";
import type {
  SignupFormDocument,
  SignupFormFieldKind,
  SignupFormTypeValue,
} from "@/lib/signup-forms/types";
import {
  publishSignupFormAction,
  unpublishSignupFormAction,
  updateSignupFormAction,
} from "@/server/actions/signup-forms";

type ListOption = { id: string; name: string };
type TagOption = { id: string; name: string };

export function SignupFormBuilder(props: {
  formId: string;
  name: string;
  status: string;
  formType: string;
  initialDocument: unknown;
  lists: ListOption[];
  tags: TagOption[];
}) {
  const initial = useMemo(
    () =>
      isSignupFormDocument(props.initialDocument)
        ? props.initialDocument
        : null,
    [props.initialDocument],
  );
  const [name, setName] = useState(props.name);
  const [status, setStatus] = useState(props.status);
  const [doc, setDoc] = useState<SignupFormDocument>(
    initial || {
      version: 1,
      formType: (props.formType as SignupFormTypeValue) || "embedded",
      fields: [createFormField("email"), createFormField("consent")],
      style: {
        backgroundColor: "#ffffff",
        textColor: "#0f172a",
        labelColor: "#334155",
        borderColor: "#cbd5e1",
        buttonBackground: "#059669",
        buttonTextColor: "#ffffff",
        buttonLabel: "Subscribe",
        borderRadius: 10,
        fontFamily: "Georgia, 'Times New Roman', serif",
        fontSize: 16,
        maxWidth: 420,
        padding: 24,
      },
      settings: {
        listIds: [],
        tagIds: [],
        source: "signup_form",
        recordConsent: true,
        doubleOptIn: false,
        confirmationEmailSubject: "Confirm your subscription",
        confirmationEmailHtml:
          "<p>Please confirm: <a href=\"{{confirm_url}}\">Confirm</a></p>",
        thankYouMessage: "Thanks for subscribing!",
        redirectUrl: null,
        honeypotEnabled: true,
        captchaEnabled: false,
      },
    },
  );
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(doc.fields[0]?.id ?? null);
  const [mobile, setMobile] = useState(false);
  const [pending, startTransition] = useTransition();
  const selected = doc.fields.find((field) => field.id === selectedFieldId) ?? null;

  function save(publish = false) {
    startTransition(async () => {
      const result = await updateSignupFormAction(props.formId, {
        name,
        formType: doc.formType,
        formJson: doc,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Save failed");
        return;
      }
      if (publish) {
        const published = await publishSignupFormAction(props.formId);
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
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/signup-forms">Back</Link>
          </Button>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="h-9 max-w-sm font-semibold" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setMobile(false)}>
            <Monitor className="mr-1 h-4 w-4" /> Desktop
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMobile(true)}>
            <Smartphone className="mr-1 h-4 w-4" /> Mobile
          </Button>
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
                  const result = await unpublishSignupFormAction(props.formId);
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

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)_320px]">
        <aside className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Fields</div>
          <div className="flex flex-wrap gap-1">
            {(["email", "first_name", "last_name", "phone", "custom", "consent"] as SignupFormFieldKind[]).map(
              (kind) => (
                <Button
                  key={kind}
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (kind === "email" && doc.fields.some((f) => f.kind === "email")) {
                      toast.error("Email field already exists");
                      return;
                    }
                    const field = createFormField(kind);
                    setDoc((prev) => ({ ...prev, fields: [...prev.fields, field] }));
                    setSelectedFieldId(field.id);
                  }}
                >
                  {kind.replace("_", " ")}
                </Button>
              ),
            )}
          </div>
          <div className="space-y-1">
            {doc.fields.map((field, index) => (
              <div
                key={field.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedFieldId(field.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedFieldId(field.id);
                  }
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-md border px-2 py-1.5 text-left text-sm ${
                  selectedFieldId === field.id ? "border-emerald-400 bg-emerald-50" : "border-slate-200"
                }`}
              >
                <span>{field.label}</span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    className="text-xs text-slate-500"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDoc((prev) => ({
                        ...prev,
                        fields: moveFormField(prev.fields, index, Math.max(0, index - 1)),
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
                        fields: moveFormField(prev.fields, index, Math.min(prev.fields.length - 1, index + 1)),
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

        <section className="flex justify-center rounded-xl border border-slate-200 bg-slate-50 p-6">
          <SignupFormPreview document={doc} formId={props.formId} mobile={mobile} />
        </section>

        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-3">
          <div>
            <Label>Form type</Label>
            <Select
              value={doc.formType}
              onValueChange={(value) =>
                setDoc((prev) => ({ ...prev, formType: value as SignupFormTypeValue }))
              }
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["embedded", "popup", "inline", "floating", "landing_page"] as const).map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selected ? (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="text-xs font-semibold uppercase text-slate-500">Selected field</div>
              <Input
                value={selected.label}
                onChange={(e) =>
                  setDoc((prev) => ({
                    ...prev,
                    fields: prev.fields.map((field) =>
                      field.id === selected.id ? { ...field, label: e.target.value } : field,
                    ),
                  }))
                }
              />
              {selected.kind !== "consent" ? (
                <Input
                  value={selected.placeholder ?? ""}
                  placeholder="Placeholder"
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      fields: prev.fields.map((field) =>
                        field.id === selected.id ? { ...field, placeholder: e.target.value } : field,
                      ),
                    }))
                  }
                />
              ) : null}
              {selected.kind === "custom" ? (
                <Input
                  value={selected.customKey ?? ""}
                  placeholder="custom key"
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      fields: prev.fields.map((field) =>
                        field.id === selected.id ? { ...field, customKey: e.target.value } : field,
                      ),
                    }))
                  }
                />
              ) : null}
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={selected.required}
                  onCheckedChange={(checked) =>
                    setDoc((prev) => ({
                      ...prev,
                      fields: prev.fields.map((field) =>
                        field.id === selected.id ? { ...field, required: Boolean(checked) } : field,
                      ),
                    }))
                  }
                />
                Required
              </label>
              {selected.kind !== "email" ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDoc((prev) => ({
                      ...prev,
                      fields: prev.fields.filter((field) => field.id !== selected.id),
                    }));
                    setSelectedFieldId(null);
                  }}
                >
                  Remove field
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="text-xs font-semibold uppercase text-slate-500">Styling</div>
            {(
              [
                ["backgroundColor", "Background"],
                ["buttonBackground", "Button"],
                ["buttonTextColor", "Button text"],
                ["textColor", "Text"],
                ["labelColor", "Labels"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center gap-2">
                <Label className="w-24 text-xs">{label}</Label>
                <Input
                  type="color"
                  className="h-8 w-14 p-1"
                  value={doc.style[key]}
                  onChange={(e) =>
                    setDoc((prev) => ({
                      ...prev,
                      style: { ...prev.style, [key]: e.target.value },
                    }))
                  }
                />
              </div>
            ))}
            <Input
              value={doc.style.buttonLabel}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  style: { ...prev.style, buttonLabel: e.target.value },
                }))
              }
              placeholder="Button label"
            />
            <Input
              value={doc.style.fontFamily}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  style: { ...prev.style, fontFamily: e.target.value },
                }))
              }
              placeholder="Font family"
            />
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="text-xs font-semibold uppercase text-slate-500">Settings</div>
            <Input
              value={doc.settings.source}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, source: e.target.value },
                }))
              }
              placeholder="Source"
            />
            <Textarea
              value={doc.settings.thankYouMessage}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, thankYouMessage: e.target.value },
                }))
              }
              placeholder="Thank-you message"
            />
            <Input
              value={doc.settings.redirectUrl ?? ""}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, redirectUrl: e.target.value || null },
                }))
              }
              placeholder="Redirect URL"
            />
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={doc.settings.doubleOptIn}
                onCheckedChange={(checked) =>
                  setDoc((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, doubleOptIn: Boolean(checked) },
                  }))
                }
              />
              Double opt-in
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={doc.settings.recordConsent}
                onCheckedChange={(checked) =>
                  setDoc((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, recordConsent: Boolean(checked) },
                  }))
                }
              />
              Record consent
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={doc.settings.honeypotEnabled}
                onCheckedChange={(checked) =>
                  setDoc((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, honeypotEnabled: Boolean(checked) },
                  }))
                }
              />
              Honeypot spam protection
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={doc.settings.captchaEnabled}
                onCheckedChange={(checked) =>
                  setDoc((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, captchaEnabled: Boolean(checked) },
                  }))
                }
              />
              CAPTCHA ready
            </label>
            <div className="space-y-1">
              <Label className="text-xs">Lists</Label>
              {props.lists.map((list) => (
                <label key={list.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={doc.settings.listIds.includes(list.id)}
                    onCheckedChange={(checked) =>
                      setDoc((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          listIds: checked
                            ? [...prev.settings.listIds, list.id]
                            : prev.settings.listIds.filter((id) => id !== list.id),
                        },
                      }))
                    }
                  />
                  {list.name}
                </label>
              ))}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tags</Label>
              {props.tags.map((tag) => (
                <label key={tag.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={doc.settings.tagIds.includes(tag.id)}
                    onCheckedChange={(checked) =>
                      setDoc((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          tagIds: checked
                            ? [...prev.settings.tagIds, tag.id]
                            : prev.settings.tagIds.filter((id) => id !== tag.id),
                        },
                      }))
                    }
                  />
                  {tag.name}
                </label>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
