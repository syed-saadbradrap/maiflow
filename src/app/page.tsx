import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getSession } from "@/lib/auth/session";

function MarketingShell({ showActions = true }: { showActions?: boolean }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,_#d1fae5,_transparent_40%),linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)]">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
          MailFlow foundation
        </div>
        <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
          MailFlow
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">
          A multi-tenant email marketing platform with secure auth, workspace isolation, and a
          production-ready dashboard foundation.
        </p>
        {showActions ? (
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/signup">Get started</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        ) : (
          <div className="mt-8 h-11 w-64 animate-pulse rounded-lg bg-emerald-100/80" />
        )}
      </div>
    </div>
  );
}

async function HomeContent() {
  const session = await getSession();
  if (session?.user) {
    redirect("/dashboard");
  }

  return <MarketingShell />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<MarketingShell showActions={false} />}>
      <HomeContent />
    </Suspense>
  );
}
