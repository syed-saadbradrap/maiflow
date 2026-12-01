import type { LandingPageDocument } from "@/lib/landing-pages/types";
import { SignupFormPreview } from "@/lib/signup-forms/render";
import type { SignupFormDocument } from "@/lib/signup-forms/types";

export function LandingPageView({
  document,
  formDocument,
  formId,
  mobile = false,
}: {
  document: LandingPageDocument;
  formDocument?: SignupFormDocument | null;
  formId?: string | null;
  mobile?: boolean;
}) {
  const maxWidth = mobile ? 420 : document.settings.maxWidth;

  return (
    <div
      style={{
        background: document.settings.backgroundColor,
        color: document.settings.textColor,
        fontFamily: document.settings.fontFamily,
        minHeight: "100%",
      }}
    >
      <div className="mx-auto space-y-8 px-4 py-10" style={{ maxWidth }}>
        {document.blocks.map((block) => {
          switch (block.type) {
            case "heading": {
              const Tag = `h${block.level}` as "h1" | "h2" | "h3";
              return (
                <Tag
                  key={block.id}
                  className={
                    block.level === 1
                      ? "text-4xl font-semibold tracking-tight"
                      : block.level === 2
                        ? "text-2xl font-semibold"
                        : "text-xl font-semibold"
                  }
                  style={{ textAlign: block.align }}
                >
                  {block.content}
                </Tag>
              );
            }
            case "text":
              return (
                <p key={block.id} className="text-base leading-relaxed opacity-90" style={{ textAlign: block.align }}>
                  {block.content}
                </p>
              );
            case "image":
              return block.src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={block.id}
                  src={block.src}
                  alt={block.alt}
                  style={{ width: "100%", maxWidth: block.width || "100%", borderRadius: 12 }}
                />
              ) : (
                <div
                  key={block.id}
                  className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500"
                >
                  Image placeholder
                </div>
              );
            case "button":
              return (
                <div key={block.id} style={{ textAlign: block.align }}>
                  <a
                    href={block.href}
                    className="inline-block rounded-lg px-5 py-2.5 text-sm font-semibold"
                    style={{ background: block.backgroundColor, color: block.textColor }}
                  >
                    {block.label}
                  </a>
                </div>
              );
            case "signup_form":
              return (
                <div key={block.id} id="signup" className="flex flex-col items-center gap-3">
                  {block.heading ? <h2 className="text-xl font-semibold">{block.heading}</h2> : null}
                  {formDocument ? (
                    <SignupFormPreview
                      document={formDocument}
                      formId={formId || block.formId || undefined}
                      mobile={mobile}
                    />
                  ) : (
                    <p className="text-sm text-slate-500">Connect a published signup form to this block.</p>
                  )}
                </div>
              );
            case "columns":
              return (
                <div key={block.id} className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-4 text-sm">{block.left}</div>
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-4 text-sm">{block.right}</div>
                </div>
              );
            case "testimonials":
              return (
                <div key={block.id} className="grid gap-4 sm:grid-cols-2">
                  {block.items.map((item, index) => (
                    <blockquote
                      key={`${block.id}-${index}`}
                      className="rounded-xl border border-slate-200 bg-white/80 p-4 text-sm"
                    >
                      <p className="italic">“{item.quote}”</p>
                      <footer className="mt-2 text-xs font-medium opacity-70">— {item.author}</footer>
                    </blockquote>
                  ))}
                </div>
              );
            case "features":
              return (
                <div key={block.id} className="grid gap-4 sm:grid-cols-3">
                  {block.items.map((item, index) => (
                    <div key={`${block.id}-${index}`} className="rounded-xl border border-slate-200 bg-white/80 p-4">
                      <div className="font-semibold">{item.title}</div>
                      <p className="mt-1 text-sm opacity-80">{item.description}</p>
                    </div>
                  ))}
                </div>
              );
            case "divider":
              return <hr key={block.id} style={{ borderColor: block.color }} />;
            case "footer":
              return (
                <footer key={block.id} className="pt-6 text-center text-xs opacity-60">
                  {block.content}
                </footer>
              );
            default:
              return null;
          }
        })}
      </div>
    </div>
  );
}
