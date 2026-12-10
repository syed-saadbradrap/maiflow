"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { signupSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/password-input";

export function SignupForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const parsed = signupSchema.safeParse({
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
      organizationName: formData.get("organizationName"),
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid signup details");
      return;
    }

    setPending(true);

    const { data, error } = await authClient.signUp.email({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      callbackURL: "/dashboard",
    });

    if (error || !data?.user) {
      setPending(false);
      toast.error(error?.message ?? "Unable to create account");
      return;
    }

    // Create tenant workspace after account creation.
    const slug = parsed.data.organizationName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);

    const orgResult = await authClient.organization.create({
      name: parsed.data.organizationName,
      slug: slug || "workspace",
    });

    if (orgResult.error) {
      setPending(false);
      toast.error(orgResult.error.message ?? "Account created, but workspace setup failed");
      router.push("/verify-email");
      return;
    }

    if (orgResult.data?.id) {
      await authClient.organization.setActive({ organizationId: orgResult.data.id });
      await fetch("/api/workspace/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: orgResult.data.id }),
      });
    }

    setPending(false);
    toast.success("Account created. Please verify your email.");
    router.push("/verify-email");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Full name</Label>
        <Input id="name" name="name" required placeholder="Alex Rivera" autoComplete="name" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="organizationName">Organization</Label>
        <Input id="organizationName" name="organizationName" required placeholder="Acme Marketing" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" required placeholder="you@company.com" autoComplete="email" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <PasswordInput id="password" name="password" required autoComplete="new-password" />
        <p className="text-xs text-slate-500">At least 8 characters with a letter and a number.</p>
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Creating account..." : "Create account"}
      </Button>
      <p className="text-center text-sm text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-emerald-700 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
