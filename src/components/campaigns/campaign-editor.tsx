"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { LayoutTemplate, Code2, PanelsTopLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { sanitizePreviewHtml } from "@/lib/security/html-sanitize";
import type { AudienceConfig } from "@/lib/validations/campaigns";
import {
  createCampaignAction,
  previewAudienceAction,
  updateCampaignAction,
} from "@/server/actions/campaigns";
import { getAudiencePickerOptionsAction } from "@/server/actions/audience";
import { listBrandsAction } from "@/server/actions/brands";

type Option = { id: string; name: string };

type AudienceEstimate = {
  totalCandidates: number;
  eligibleCount: number;
  excluded: Record<string, number>;
};

type BrandOption = {
  id: string;
  name: string;
  fromName: string;
  fromEmail: string;
  replyToEmail: string | null;
  isDefault?: boolean;
};

type CampaignEditorProps = {
  mode: "create" | "edit";
  campaignId?: string;
  lists: Option[];
  tags: Option[];
  segments: Option[];
  brands: BrandOption[];
  providers: Array<{ id: string; name: string; type: string }>;
  defaults: {
    fromName: string;
    fromEmail: string;
    replyToEmail: string;
    timezone: string;
  };
  initial?: {
    name: string;
    subject: string;
    previewText: string;
    fromName: string;
    fromEmail: string;
    replyToEmail: string;
    brandId: string | null;
    htmlContent: string;
    textContent: string;
    timezone: string;
    providerConfigId: string | null;
    audienceConfig: AudienceConfig;
  };
};

const DEFAULT_HTML = `<p>Hi {{first_name|there}},</p>
<p>Thanks for being part of our community at {{company|our company}}.</p>
<p>We're sharing an update we think you'll find useful.</p>
<p>— The team</p>`;

function emptyAudience(): AudienceConfig {
  return {
    listIds: [],
    segmentIds: [],
    tagIds: [],
    excludeListIds: [],
    includeAllSubscribed: false,
  };
}

function toggleId(ids: string[], id: string, checked: boolean) {
  if (checked) return ids.includes(id) ? ids : [...ids, id];
  return ids.filter((value) => value !== id);
}

export function CampaignEditor({
  mode,
  campaignId,
  lists: initialLists,
  tags: initialTags,
  segments: initialSegments,
  brands: initialBrands,
  providers,
  defaults,
  initial,
}: CampaignEditorProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<AudienceEstimate | null>(null);
  const [lists, setLists] = useState(initialLists);
  const [tags, setTags] = useState(initialTags);
  const [segments, setSegments] = useState(initialSegments);
  const [brands, setBrands] = useState(initialBrands);

  useEffect(() => {
    let cancelled = false;
    let lastFetch = Date.now();
    const STALE_MS = 45_000;

    async function refreshOptions(force = false) {
      if (!force && Date.now() - lastFetch < STALE_MS) return;
      const [pickerResult, brandsResult] = await Promise.all([
        getAudiencePickerOptionsAction(),
        listBrandsAction(),
      ]);
      if (cancelled) return;
      lastFetch = Date.now();
      if (pickerResult.ok) {
        setLists(pickerResult.data.lists);
        setTags(pickerResult.data.tags.map((t) => ({ id: t.id, name: t.name })));
        setSegments(pickerResult.data.segments);
      }
      if (brandsResult.ok) {
        setBrands(
          brandsResult.data.map((b) => ({
            id: b.id,
            name: b.name,
            fromName: b.fromName,
            fromEmail: b.fromEmail,
            replyToEmail: b.replyToEmail,
            isDefault: b.isDefault,
          })),
        );
      }
    }

    // SSR props paint first — only soft-refresh when user returns to the tab.
    function onVisibility() {
      if (document.visibilityState === "visible") void refreshOptions(false);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const [name, setName] = useState(initial?.name ?? "");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [previewText, setPreviewText] = useState(initial?.previewText ?? "");
  const [fromName, setFromName] = useState(initial?.fromName ?? defaults.fromName);
  const [fromEmail, setFromEmail] = useState(initial?.fromEmail ?? defaults.fromEmail);
  const [replyToEmail, setReplyToEmail] = useState(
    initial?.replyToEmail ?? defaults.replyToEmail,
  );
  const [htmlContent, setHtmlContent] = useState(initial?.htmlContent ?? DEFAULT_HTML);
  const [textContent, setTextContent] = useState(initial?.textContent ?? "");
  const [timezone, setTimezone] = useState(initial?.timezone ?? defaults.timezone);
  const [providerConfigId, setProviderConfigId] = useState(
    initial?.providerConfigId ?? providers[0]?.id ?? "",
  );
  const [audienceConfig, setAudienceConfig] = useState<AudienceConfig>(
    initial?.audienceConfig ?? emptyAudience(),
  );
  // New campaigns default to workspace default/first brand; edits keep saved brand (or none).
  const [brandId, setBrandId] = useState(
    initial
      ? (initial.brandId ?? "")
      : (brands.find((b) => b.isDefault)?.id ?? brands[0]?.id ?? ""),
  );

  function applyBrand(nextId: string) {
    setBrandId(nextId);
    const brand = brands.find((b) => b.id === nextId);
    if (!brand) return;
    setFromName(brand.fromName);
    setFromEmail(brand.fromEmail);
    setReplyToEmail(brand.replyToEmail ?? brand.fromEmail);
  }

  const audienceSummary = useMemo(() => {
    const parts: string[] = [];
    if (audienceConfig.includeAllSubscribed) parts.push("All subscribed");
    if (audienceConfig.listIds.length) parts.push(`${audienceConfig.listIds.length} list(s)`);
    if (audienceConfig.segmentIds.length) {
      parts.push(`${audienceConfig.segmentIds.length} segment(s)`);
    }
    if (audienceConfig.tagIds.length) parts.push(`${audienceConfig.tagIds.length} tag(s)`);
    if (audienceConfig.excludeListIds.length) {
      parts.push(`excluding ${audienceConfig.excludeListIds.length} list(s)`);
    }
    return parts.length ? parts.join(" · ") : "No audience selected";
  }, [audienceConfig]);

  function buildPayload() {
    return {
      name,
      subject,
      previewText: previewText || null,
      fromName,
      fromEmail,
      replyToEmail: replyToEmail || null,
      brandId: brandId || null,
      htmlContent,
      textContent: textContent || null,
      audienceConfig,
      timezone,
      providerConfigId: providerConfigId || null,
    };
  }

  function save(options: { redirectToDetail?: boolean; redirectToDesign?: boolean } = {}) {
    const { redirectToDetail = false, redirectToDesign = false } = options;
    setError(null);
    startTransition(async () => {
      const payload = buildPayload();
      // Visual designer needs a draft id — fill temporary name/subject if blank.
      if (redirectToDesign) {
        if (!payload.name.trim()) {
          payload.name = "Untitled campaign";
          setName(payload.name);
        }
        if (!payload.subject.trim()) {
          payload.subject = "Untitled subject";
          setSubject(payload.subject);
        }
        if (!payload.fromName.trim()) {
          payload.fromName = defaults.fromName || "MailFlow";
          setFromName(payload.fromName);
        }
        if (!payload.fromEmail.trim()) {
          payload.fromEmail = defaults.fromEmail || "noreply@example.com";
          setFromEmail(payload.fromEmail);
        }
      }
      const result =
        mode === "edit" && campaignId
          ? await updateCampaignAction(campaignId, payload)
          : await createCampaignAction(payload);

      if (!result.ok) {
        setError(result.message ?? "Could not save campaign");
        toast.error(result.message ?? "Could not save campaign");
        return;
      }

      toast.success(mode === "edit" ? "Campaign saved" : "Draft created");
      if (redirectToDesign) {
        router.push(`/campaigns/${result.data.id}/design`);
      } else if (redirectToDetail) {
        router.push(`/campaigns/${result.data.id}`);
      } else if (mode === "create") {
        router.push(`/campaigns/${result.data.id}/edit`);
      } else {
        router.refresh();
      }
    });
  }

  function previewAudience() {
    setError(null);
    startTransition(async () => {
      const result = await previewAudienceAction(audienceConfig);
      if (!result.ok) {
        setError(result.message ?? "Could not estimate audience");
        toast.error(result.message ?? "Could not estimate audience");
        return;
      }
      setEstimate(result.data);
      toast.success(`${result.data.eligibleCount} eligible recipients`);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {mode === "create" ? "New campaign" : "Edit campaign"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Save as draft, estimate recipients, then confirm send from the campaign page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {campaignId ? (
            <>
              <Button variant="outline" asChild>
                <Link href={`/campaigns/${campaignId}`}>Back to campaign</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/campaigns/${campaignId}/design`}>Visual designer</Link>
              </Button>
            </>
          ) : (
            <Button variant="outline" asChild>
              <Link href="/campaigns">Cancel</Link>
            </Button>
          )}
          <Button variant="outline" disabled={pending} onClick={() => save()}>
            Save draft
          </Button>
          <Button disabled={pending} onClick={() => save({ redirectToDetail: true })}>
            Save &amp; continue
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Campaign details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="campaign-name">
                  Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="campaign-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="March product update"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="campaign-subject">
                  Subject <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="campaign-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="What's new this month"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="campaign-preview">Preview text</Label>
                <Input
                  id="campaign-preview"
                  value={previewText}
                  onChange={(e) => setPreviewText(e.target.value)}
                  placeholder="A short inbox preview"
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Sender</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {brands.length > 0 ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Sending as brand</Label>
                  <Select value={brandId || undefined} onValueChange={applyBrand}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a brand" />
                    </SelectTrigger>
                    <SelectContent>
                      {brands.map((brand) => (
                        <SelectItem key={brand.id} value={brand.id}>
                          {brand.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-slate-500">
                    Choosing a brand fills sender fields below. Manage brands in{" "}
                    <Link href="/settings/brands" className="text-emerald-700 hover:underline">
                      Settings → Brands
                    </Link>
                    .
                  </p>
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="from-name">
                  Sender name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="from-name"
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="from-email">
                  Sender email <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="from-email"
                  type="email"
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reply-to">Reply-to email</Label>
                <Input
                  id="reply-to"
                  type="email"
                  value={replyToEmail}
                  onChange={(e) => setReplyToEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Timezone</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger>
                    <SelectValue placeholder="Timezone" />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      "UTC",
                      "America/New_York",
                      "America/Chicago",
                      "America/Denver",
                      "America/Los_Angeles",
                      "Europe/London",
                      "Europe/Berlin",
                      "Asia/Karachi",
                      "Asia/Dubai",
                      "Asia/Tokyo",
                    ].map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Email provider</Label>
                {providers.length === 0 ? (
                  <>
                    <Select disabled>
                      <SelectTrigger>
                        <SelectValue placeholder="No providers configured" />
                      </SelectTrigger>
                    </Select>
                    <p className="text-xs text-amber-700">
                      Add an email provider in Settings before sending campaigns.
                    </p>
                  </>
                ) : (
                  <>
                    <Select value={providerConfigId} onValueChange={setProviderConfigId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select provider" />
                      </SelectTrigger>
                      <SelectContent>
                        {providers.map((provider) => (
                          <SelectItem key={provider.id} value={provider.id}>
                            {provider.name} ({provider.type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-slate-500">
                      Use the development provider for safe testing. Live SES/SMTP requires
                      ENABLE_EMAIL_SENDING=true.
                    </p>
                  </>
                )}
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Email content</h2>
              <p className="text-xs text-slate-500">
                Tokens: {"{{first_name}}"}, {"{{last_name}}"}, {"{{email}}"}, {"{{company}}"} with
                optional {"{{first_name|there}}"} fallbacks
              </p>
            </div>

            <Tabs defaultValue="visual" className="w-full">
              <TabsList>
                <TabsTrigger value="visual" className="gap-1.5">
                  <LayoutTemplate className="h-3.5 w-3.5" />
                  Visual
                </TabsTrigger>
                <TabsTrigger value="html" className="gap-1.5">
                  <Code2 className="h-3.5 w-3.5" />
                  HTML
                </TabsTrigger>
              </TabsList>

              <TabsContent value="visual" className="space-y-4">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900">Visual email designer</p>
                      <p className="max-w-xl text-xs leading-relaxed text-slate-600">
                        Click the button to open the drag-and-drop editor. Add Heading, Text, Image,
                        Button blocks on the left — edit them on the right. Your HTML tab stays in
                        sync after you save.
                      </p>
                    </div>
                    {campaignId ? (
                      <Button size="lg" className="shrink-0" asChild>
                        <Link href={`/campaigns/${campaignId}/design`}>
                          <PanelsTopLeft className="mr-2 h-4 w-4" />
                          Edit visually
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        size="lg"
                        className="shrink-0"
                        disabled={pending}
                        onClick={() => save({ redirectToDesign: true })}
                      >
                        <PanelsTopLeft className="mr-2 h-4 w-4" />
                        {pending ? "Opening…" : "Open visual editor"}
                      </Button>
                    )}
                  </div>
                </div>
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  <div className="border-b border-slate-200 bg-white px-3 py-2">
                    <p className="text-xs font-medium text-slate-600">Quick preview (read-only)</p>
                  </div>
                  <iframe
                    title="Email preview"
                    className="min-h-[280px] w-full bg-white"
                    sandbox=""
                    srcDoc={sanitizePreviewHtml(htmlContent)}
                  />
                </div>
                <p className="text-xs text-slate-500">
                  Need raw markup? Use the HTML tab for full source editing.
                </p>
              </TabsContent>

              <TabsContent value="html" className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="html-content">
                    HTML content <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id="html-content"
                    value={htmlContent}
                    onChange={(e) => setHtmlContent(e.target.value)}
                    className="min-h-[260px] font-mono text-xs"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="text-content">Plain text (optional)</Label>
                  <Textarea
                    id="text-content"
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    className="min-h-[120px] font-mono text-xs"
                  />
                </div>
              </TabsContent>
            </Tabs>
          </section>
        </div>

        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Audience</h2>
            <p className="text-sm text-slate-500">{audienceSummary}</p>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={audienceConfig.includeAllSubscribed}
                onCheckedChange={(checked) =>
                  setAudienceConfig((prev) => ({
                    ...prev,
                    includeAllSubscribed: checked === true,
                  }))
                }
              />
              Include all subscribed contacts
            </label>

            <AudienceMultiSelect
              title="Lists"
              options={lists}
              selected={audienceConfig.listIds}
              onChange={(listIds) => setAudienceConfig((prev) => ({ ...prev, listIds }))}
            />
            <AudienceMultiSelect
              title="Segments"
              options={segments}
              selected={audienceConfig.segmentIds}
              onChange={(segmentIds) => setAudienceConfig((prev) => ({ ...prev, segmentIds }))}
            />
            <AudienceMultiSelect
              title="Tags"
              options={tags}
              selected={audienceConfig.tagIds}
              onChange={(tagIds) => setAudienceConfig((prev) => ({ ...prev, tagIds }))}
            />
            <AudienceMultiSelect
              title="Exclusion lists"
              options={lists}
              selected={audienceConfig.excludeListIds}
              onChange={(excludeListIds) =>
                setAudienceConfig((prev) => ({ ...prev, excludeListIds }))
              }
            />

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={pending}
              onClick={previewAudience}
            >
              Calculate recipients
            </Button>

            {estimate ? (
              <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Candidates</span>
                  <span className="font-medium text-slate-900">{estimate.totalCandidates}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Eligible</span>
                  <span className="font-semibold text-emerald-700">{estimate.eligibleCount}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 text-xs text-slate-500">
                  Exclusions applied for unsubscribed, suppressed, bounced, complained, invalid,
                  missing consent, duplicates, and exclusion lists.
                </div>
                <ul className="grid grid-cols-2 gap-1 text-xs text-slate-600">
                  {Object.entries(estimate.excluded).map(([key, value]) => (
                    <li key={key} className="flex justify-between gap-2">
                      <span>{key}</span>
                      <span>{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}

function AudienceMultiSelect({
  title,
  options,
  selected,
  onChange,
}: {
  title: string;
  options: Option[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{title}</Label>
      {options.length === 0 ? (
        <p className="text-xs text-slate-500">None available</p>
      ) : (
        <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border border-slate-200 p-3">
          {options.map((option) => {
            const checked = selected.includes(option.id);
            return (
              <label key={option.id} className="flex items-center gap-2 text-sm text-slate-700">
                <Checkbox
                  checked={checked}
                  onCheckedChange={(value) =>
                    onChange(toggleId(selected, option.id, value === true))
                  }
                />
                {option.name}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
