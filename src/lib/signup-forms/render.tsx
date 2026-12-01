import type { CSSProperties } from "react";
import type { SignupFormDocument, SignupFormField } from "@/lib/signup-forms/types";

function fieldName(field: SignupFormField) {
  if (field.kind === "email") return "email";
  if (field.kind === "first_name") return "firstName";
  if (field.kind === "last_name") return "lastName";
  if (field.kind === "phone") return "phone";
  if (field.kind === "consent") return "consent";
  return `custom.${field.customKey || field.id}`;
}

export function SignupFormPreview({
  document,
  formId,
  action,
  mobile = false,
}: {
  document: SignupFormDocument;
  formId?: string;
  action?: string;
  mobile?: boolean;
}) {
  const { style, fields, settings } = document;
  const width = mobile ? Math.min(360, style.maxWidth) : style.maxWidth;
  const wrap: CSSProperties = {
    background: style.backgroundColor,
    color: style.textColor,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    borderRadius: style.borderRadius,
    padding: style.padding,
    maxWidth: width,
    width: "100%",
    border: `1px solid ${style.borderColor}`,
    boxSizing: "border-box",
  };

  return (
    <form
      method="post"
      action={action || (formId ? `/api/signup-forms/${formId}/submit` : undefined)}
      style={wrap}
      className="space-y-3"
    >
      {fields.map((field) => {
        const name = fieldName(field);
        if (field.kind === "consent") {
          return (
            <label key={field.id} className="flex items-start gap-2 text-sm" style={{ color: style.labelColor }}>
              <input type="checkbox" name={name} value="true" required={field.required} className="mt-1" />
              <span>{field.label}</span>
            </label>
          );
        }
        return (
          <div key={field.id} className="space-y-1">
            <label className="block text-sm font-medium" style={{ color: style.labelColor }}>
              {field.label}
              {field.required ? " *" : ""}
            </label>
            <input
              name={name}
              type={field.kind === "email" ? "email" : field.kind === "phone" ? "tel" : "text"}
              placeholder={field.placeholder}
              required={field.required}
              className="w-full border px-3 py-2 outline-none"
              style={{
                borderColor: style.borderColor,
                borderRadius: Math.max(4, style.borderRadius - 4),
                color: style.textColor,
                background: "#fff",
              }}
            />
            {field.helpText ? (
              <p className="text-xs opacity-70">{field.helpText}</p>
            ) : null}
          </div>
        );
      })}
      {settings.honeypotEnabled ? (
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          style={{ position: "absolute", left: "-10000px", opacity: 0, height: 0, width: 0 }}
        />
      ) : null}
      <button
        type="submit"
        className="w-full px-4 py-2 text-sm font-semibold"
        style={{
          background: style.buttonBackground,
          color: style.buttonTextColor,
          borderRadius: Math.max(4, style.borderRadius - 2),
        }}
      >
        {style.buttonLabel}
      </button>
    </form>
  );
}
