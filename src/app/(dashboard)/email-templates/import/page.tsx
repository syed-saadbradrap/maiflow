import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireWorkspacePermission } from "@/lib/auth/session";
import { TemplateImportWizard } from "@/components/email-designer/template-import-wizard";
import { Button } from "@/components/ui/button";

export const instant = false;

export default async function EmailTemplateImportPage() {
  await requireWorkspacePermission("templates:write");

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-slate-500">
          <Link href="/email-templates">
            <ArrowLeft className="h-4 w-4" />
            Back to templates
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Import templates</h1>
        <p className="mt-1 text-sm text-slate-500">
          Bring in Mailchimp-style HTML exports or ZIP packs and turn them into editable MailFlow
          templates.
        </p>
      </div>
      <TemplateImportWizard />
    </div>
  );
}
