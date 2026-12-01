"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { contactStatuses, consentStatuses } from "@/lib/validations/audience";
import { cn } from "@/lib/utils/cn";

export type ContactFormState = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  company: string;
  address: string;
  birthday: string;
  source: string;
  status: string;
  consentStatus: string;
  consentSource: string;
  consentAt: string;
  customFieldsRaw: string; // key=value lines, one per line
  tagIds: string[];
  listIds: string[];
  note: string;
};

export const EMPTY_CONTACT_FORM: ContactFormState = {
  email: "",
  firstName: "",
  lastName: "",
  phone: "",
  company: "",
  address: "",
  birthday: "",
  source: "",
  status: "subscribed",
  consentStatus: "unknown",
  consentSource: "",
  consentAt: "",
  customFieldsRaw: "",
  tagIds: [],
  listIds: [],
  note: "",
};

/** Parse "key=value" lines into a plain object. Blank / malformed lines are skipped. */
export function parseCustomFields(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

/** Serialize a plain object back to "key=value" lines. */
export function serializeCustomFields(obj: Record<string, unknown>): string {
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${v ?? ""}`)
    .join("\n");
}

type TagOption = { id: string; name: string; color: string };
type ListOption = { id: string; name: string };

interface ContactFormFieldsProps {
  value: ContactFormState;
  onChange: (patch: Partial<ContactFormState>) => void;
  tags?: TagOption[];
  lists?: ListOption[];
  /** Show the note field (useful only on create) */
  showNote?: boolean;
  /** Disable email field for edits */
  emailReadonly?: boolean;
}

export function ContactFormFields({
  value,
  onChange,
  tags = [],
  lists = [],
  showNote = false,
  emailReadonly = false,
}: ContactFormFieldsProps) {
  function field(key: keyof ContactFormState) {
    return {
      value: value[key] as string,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        onChange({ [key]: e.target.value }),
    };
  }

  function toggleId(
    list: string[],
    id: string,
    key: "tagIds" | "listIds",
  ) {
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    onChange({ [key]: next });
  }

  return (
    <div className="space-y-4">
      {/* Email */}
      <div className="space-y-1.5">
        <Label htmlFor="cf-email">
          Email <span className="text-red-500">*</span>
        </Label>
        <Input
          id="cf-email"
          type="email"
          placeholder="jane@example.com"
          readOnly={emailReadonly}
          className={cn(emailReadonly && "bg-slate-50 cursor-default")}
          {...field("email")}
        />
      </div>

      {/* Name row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cf-first">First name</Label>
          <Input id="cf-first" placeholder="Jane" {...field("firstName")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-last">Last name</Label>
          <Input id="cf-last" placeholder="Doe" {...field("lastName")} />
        </div>
      </div>

      {/* Phone & Company */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cf-phone">Phone</Label>
          <Input id="cf-phone" type="tel" placeholder="+1 555 000 0000" {...field("phone")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-company">Company</Label>
          <Input id="cf-company" placeholder="Acme Inc." {...field("company")} />
        </div>
      </div>

      {/* Address */}
      <div className="space-y-1.5">
        <Label htmlFor="cf-address">Address</Label>
        <Input id="cf-address" placeholder="123 Main St, Springfield" {...field("address")} />
      </div>

      {/* Birthday & Source */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cf-birthday">Birthday</Label>
          <Input id="cf-birthday" type="date" {...field("birthday")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-source">Source</Label>
          <Input id="cf-source" placeholder="website, referral…" {...field("source")} />
        </div>
      </div>

      {/* Status & Consent status */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cf-status">Status</Label>
          <Select value={value.status} onValueChange={(v) => onChange({ status: v })}>
            <SelectTrigger id="cf-status">
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent>
              {contactStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {s.replaceAll("_", " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-consent">Consent status</Label>
          <Select value={value.consentStatus} onValueChange={(v) => onChange({ consentStatus: v })}>
            <SelectTrigger id="cf-consent">
              <SelectValue placeholder="Select consent" />
            </SelectTrigger>
            <SelectContent>
              {consentStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {s.replaceAll("_", " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Consent source & Consent at */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cf-csource">Consent source</Label>
          <Input id="cf-csource" placeholder="signup form, manual…" {...field("consentSource")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-cat">Consent date</Label>
          <Input id="cf-cat" type="date" {...field("consentAt")} />
        </div>
      </div>

      {/* Custom fields */}
      <div className="space-y-1.5">
        <Label htmlFor="cf-custom">
          Custom fields{" "}
          <span className="text-xs font-normal text-slate-500">(key=value, one per line)</span>
        </Label>
        <Textarea
          id="cf-custom"
          rows={3}
          placeholder={"plan=pro\nloyalty_tier=gold"}
          className="font-mono text-xs"
          {...field("customFieldsRaw")}
        />
      </div>

      {/* Tags multi-select */}
      {tags.length > 0 && (
        <div className="space-y-1.5">
          <Label>Tags</Label>
          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-md border border-slate-200 p-2">
            {tags.map((tag) => (
              <label
                key={tag.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-slate-50"
              >
                <Checkbox
                  checked={value.tagIds.includes(tag.id)}
                  onCheckedChange={() => toggleId(value.tagIds, tag.id, "tagIds")}
                />
                <span
                  className="h-2 w-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: tag.color ?? "#16a34a" }}
                />
                <span className="truncate">{tag.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Lists multi-select */}
      {lists.length > 0 && (
        <div className="space-y-1.5">
          <Label>Lists</Label>
          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-md border border-slate-200 p-2">
            {lists.map((list) => (
              <label
                key={list.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-slate-50"
              >
                <Checkbox
                  checked={value.listIds.includes(list.id)}
                  onCheckedChange={() => toggleId(value.listIds, list.id, "listIds")}
                />
                <span className="truncate">{list.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Note (create only) */}
      {showNote && (
        <div className="space-y-1.5">
          <Label htmlFor="cf-note">Initial note</Label>
          <Textarea
            id="cf-note"
            rows={2}
            placeholder="Optional note to attach…"
            {...field("note")}
          />
        </div>
      )}
    </div>
  );
}
