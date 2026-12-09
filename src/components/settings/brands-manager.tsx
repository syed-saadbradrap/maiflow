"use client";

import { useState, useTransition } from "react";
import { Building2, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createBrandAction,
  deleteBrandAction,
  setDefaultBrandAction,
  updateBrandAction,
} from "@/server/actions/brands";

type BrandRecord = {
  id: string;
  name: string;
  fromName: string;
  fromEmail: string;
  replyToEmail: string | null;
  companyName: string | null;
  mailingAddress: string | null;
  isDefault: boolean;
};

interface BrandsManagerProps {
  initialBrands: BrandRecord[];
  canWrite: boolean;
}

function BrandFormDialog({
  open,
  onClose,
  brand,
  canWrite,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  brand?: BrandRecord | null;
  canWrite: boolean;
  onSaved: (saved: BrandRecord) => void;
}) {
  const [name, setName] = useState(brand?.name ?? "");
  const [fromName, setFromName] = useState(brand?.fromName ?? "");
  const [fromEmail, setFromEmail] = useState(brand?.fromEmail ?? "");
  const [replyToEmail, setReplyToEmail] = useState(brand?.replyToEmail ?? "");
  const [companyName, setCompanyName] = useState(brand?.companyName ?? "");
  const [mailingAddress, setMailingAddress] = useState(brand?.mailingAddress ?? "");
  const [isDefault, setIsDefault] = useState(brand?.isDefault ?? false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!next) {
      onClose();
    } else {
      setName(brand?.name ?? "");
      setFromName(brand?.fromName ?? "");
      setFromEmail(brand?.fromEmail ?? "");
      setReplyToEmail(brand?.replyToEmail ?? "");
      setCompanyName(brand?.companyName ?? "");
      setMailingAddress(brand?.mailingAddress ?? "");
      setIsDefault(brand?.isDefault ?? false);
      setError(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    setError(null);
    const payload = {
      name,
      fromName,
      fromEmail,
      replyToEmail: replyToEmail.trim() || null,
      companyName: companyName.trim() || null,
      mailingAddress: mailingAddress.trim() || null,
      isDefault,
    };
    startTransition(async () => {
      if (brand) {
        const result = await updateBrandAction(brand.id, payload);
        if (result.ok) {
          toast.success("Brand updated");
          onSaved({
            id: result.data.id,
            name: result.data.name,
            fromName: result.data.fromName,
            fromEmail: result.data.fromEmail,
            replyToEmail: result.data.replyToEmail,
            companyName: result.data.companyName,
            mailingAddress: result.data.mailingAddress,
            isDefault: result.data.isDefault,
          });
          onClose();
        } else {
          setError(result.message ?? "Failed to update brand");
        }
      } else {
        const result = await createBrandAction(payload);
        if (result.ok) {
          toast.success("Brand created");
          onSaved({
            id: result.data.id,
            name: result.data.name,
            fromName: result.data.fromName,
            fromEmail: result.data.fromEmail,
            replyToEmail: result.data.replyToEmail,
            companyName: result.data.companyName,
            mailingAddress: result.data.mailingAddress,
            isDefault: result.data.isDefault,
          });
          onClose();
        } else {
          setError(result.message ?? "Failed to create brand");
        }
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{brand ? "Edit brand" : "Create brand"}</DialogTitle>
          <DialogDescription>
            Sender identity for campaigns. SMTP providers stay workspace-level in Settings.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="brand-name">
              Brand name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="brand-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Marketing"
              required
              disabled={!canWrite}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="brand-from-name">
                From name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="brand-from-name"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                required
                disabled={!canWrite}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="brand-from-email">
                From email <span className="text-red-500">*</span>
              </Label>
              <Input
                id="brand-from-email"
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                required
                disabled={!canWrite}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="brand-reply-to">Reply-to email</Label>
            <Input
              id="brand-reply-to"
              type="email"
              value={replyToEmail}
              onChange={(e) => setReplyToEmail(e.target.value)}
              placeholder="Defaults to from email when empty"
              disabled={!canWrite}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="brand-company">Company name</Label>
            <Input
              id="brand-company"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              disabled={!canWrite}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="brand-address">Mailing address</Label>
            <Textarea
              id="brand-address"
              value={mailingAddress}
              onChange={(e) => setMailingAddress(e.target.value)}
              rows={2}
              disabled={!canWrite}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox
              checked={isDefault}
              onCheckedChange={(v) => setIsDefault(v === true)}
              disabled={!canWrite}
            />
            Set as default brand for new campaigns
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!canWrite || pending || !name.trim()}>
              {pending ? "Saving…" : brand ? "Save changes" : "Create brand"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteBrandDialog({
  open,
  onClose,
  brand,
  canWrite,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  brand: BrandRecord | null;
  canWrite: boolean;
  onDeleted: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    if (!brand || !canWrite) return;
    startTransition(async () => {
      const result = await deleteBrandAction(brand.id);
      if (result.ok) {
        toast.success(`"${brand.name}" deleted`);
        onDeleted(brand.id);
        onClose();
      } else {
        toast.error(result.message ?? "Failed to delete brand");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{brand?.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            Campaigns linked to this brand will keep their saved sender fields. This cannot be
            undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={!canWrite || pending}>
            {pending ? "Deleting…" : "Delete brand"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BrandsManager({ initialBrands, canWrite }: BrandsManagerProps) {
  const [brands, setBrands] = useState<BrandRecord[]>(initialBrands);
  const [showCreate, setShowCreate] = useState(false);
  const [editBrand, setEditBrand] = useState<BrandRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BrandRecord | null>(null);
  const [pendingDefault, startDefaultTransition] = useTransition();

  function handleSaved(saved: BrandRecord) {
    setBrands((prev) => {
      const clearedDefaults = saved.isDefault
        ? prev.map((b) => ({ ...b, isDefault: b.id === saved.id }))
        : prev;
      const idx = clearedDefaults.findIndex((b) => b.id === saved.id);
      if (idx >= 0) {
        const next = [...clearedDefaults];
        next[idx] = saved;
        return next;
      }
      return saved.isDefault
        ? [...clearedDefaults.map((b) => ({ ...b, isDefault: false })), saved]
        : [...clearedDefaults, saved];
    });
  }

  function handleDeleted(id: string) {
    setBrands((prev) => {
      const remaining = prev.filter((b) => b.id !== id);
      if (remaining.length > 0 && !remaining.some((b) => b.isDefault)) {
        return remaining.map((b, i) => (i === 0 ? { ...b, isDefault: true } : b));
      }
      return remaining;
    });
  }

  function handleSetDefault(brand: BrandRecord) {
    if (!canWrite || brand.isDefault) return;
    startDefaultTransition(async () => {
      const result = await setDefaultBrandAction(brand.id);
      if (result.ok) {
        toast.success(`"${brand.name}" is now the default`);
        setBrands((prev) =>
          prev.map((b) => ({ ...b, isDefault: b.id === brand.id })),
        );
      } else {
        toast.error(result.message ?? "Could not set default brand");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {brands.length} brand{brands.length !== 1 ? "s" : ""}
        </p>
        <Button size="sm" onClick={() => setShowCreate(true)} disabled={!canWrite}>
          <Plus className="h-4 w-4" />
          New brand
        </Button>
      </div>

      {brands.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
          <Building2 className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No brands yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Create sender profiles so campaigns can pick who they send as.
          </p>
          {canWrite ? (
            <Button size="sm" className="mt-4" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" /> Create brand
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {brands.map((brand) => (
            <div key={brand.id} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50/60">
              <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                <Building2 className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-slate-900">{brand.name}</p>
                  {brand.isDefault ? (
                    <Badge variant="secondary" className="text-xs">
                      Default
                    </Badge>
                  ) : null}
                </div>
                <p className="truncate text-xs text-slate-500">
                  {brand.fromName} &lt;{brand.fromEmail}&gt;
                </p>
              </div>
              <div className="flex flex-shrink-0 items-center gap-1">
                {!brand.isDefault && canWrite ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-slate-500"
                    disabled={pendingDefault}
                    onClick={() => handleSetDefault(brand)}
                  >
                    <Star className="mr-1 h-3.5 w-3.5" />
                    Set default
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-slate-700"
                  onClick={() => setEditBrand(brand)}
                  disabled={!canWrite}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="sr-only">Edit</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-red-600"
                  onClick={() => setDeleteTarget(brand)}
                  disabled={!canWrite}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sr-only">Delete</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <BrandFormDialog
        key="create"
        open={showCreate}
        onClose={() => setShowCreate(false)}
        canWrite={canWrite}
        onSaved={handleSaved}
      />
      <BrandFormDialog
        key={editBrand?.id ?? "edit"}
        open={!!editBrand}
        onClose={() => setEditBrand(null)}
        brand={editBrand}
        canWrite={canWrite}
        onSaved={(saved) => {
          handleSaved(saved);
          setEditBrand(null);
        }}
      />
      <DeleteBrandDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        brand={deleteTarget}
        canWrite={canWrite}
        onDeleted={handleDeleted}
      />
    </div>
  );
}