"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { authClient, useSession } from "@/lib/auth/client";

export default function VerifyEmailPage() {
  const { data } = useSession();
  const [pending, setPending] = useState(false);

  async function resend() {
    if (!data?.user?.email) {
      toast.error("Sign in again to resend verification");
      return;
    }
    setPending(true);
    const { error } = await authClient.sendVerificationEmail({
      email: data.user.email,
      callbackURL: "/dashboard",
    });
    setPending(false);
    if (error) {
      toast.error(error.message ?? "Unable to resend verification email");
      return;
    }
    toast.success("Verification email sent. In development, check server logs.");
  }

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Confirm your inbox to unlock the full dashboard"
    >
      <div className="space-y-4 text-sm text-slate-600">
        <p>
          We sent a verification link to{" "}
          <span className="font-medium text-slate-900">{data?.user?.email ?? "your email"}</span>.
          In local development the link is also printed in the server console.
        </p>
        <Button onClick={resend} disabled={pending} className="w-full">
          {pending ? "Sending..." : "Resend verification email"}
        </Button>
        <p className="text-center">
          <Link href="/login" className="font-medium text-emerald-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
