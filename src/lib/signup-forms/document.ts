import { nanoid } from "nanoid";
import type {
  SignupFormDocument,
  SignupFormField,
  SignupFormFieldKind,
  SignupFormSettings,
  SignupFormStyle,
  SignupFormTypeValue,
} from "@/lib/signup-forms/types";
import {
  DEFAULT_FORM_SETTINGS,
  DEFAULT_FORM_STYLE,
} from "@/lib/signup-forms/types";

const FIELD_DEFAULTS: Record<
  SignupFormFieldKind,
  Omit<SignupFormField, "id">
> = {
  email: {
    kind: "email",
    label: "Email",
    placeholder: "you@example.com",
    required: true,
  },
  first_name: {
    kind: "first_name",
    label: "First name",
    placeholder: "Alex",
    required: false,
  },
  last_name: {
    kind: "last_name",
    label: "Last name",
    placeholder: "Rivera",
    required: false,
  },
  phone: {
    kind: "phone",
    label: "Phone",
    placeholder: "+1 555 0100",
    required: false,
  },
  custom: {
    kind: "custom",
    label: "Custom field",
    placeholder: "",
    required: false,
    customKey: "custom_field",
  },
  consent: {
    kind: "consent",
    label: "I agree to receive marketing emails",
    required: true,
  },
};

export function createFormField(kind: SignupFormFieldKind): SignupFormField {
  return { id: nanoid(8), ...FIELD_DEFAULTS[kind] };
}

export function createEmptyFormDocument(
  formType: SignupFormTypeValue = "embedded",
  settings?: Partial<SignupFormSettings>,
  style?: Partial<SignupFormStyle>,
): SignupFormDocument {
  return {
    version: 1,
    formType,
    fields: [
      createFormField("email"),
      createFormField("first_name"),
      createFormField("consent"),
    ],
    style: { ...DEFAULT_FORM_STYLE, ...style },
    settings: { ...DEFAULT_FORM_SETTINGS, ...settings },
  };
}

export function isSignupFormDocument(value: unknown): value is SignupFormDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as SignupFormDocument;
  return (
    doc.version === 1 &&
    Array.isArray(doc.fields) &&
    typeof doc.style === "object" &&
    typeof doc.settings === "object"
  );
}

export function validateSignupFormDocument(doc: SignupFormDocument): string[] {
  const errors: string[] = [];
  if (!doc.fields.some((field) => field.kind === "email")) {
    errors.push("Form must include an email field");
  }
  if (doc.fields.filter((field) => field.kind === "email").length > 1) {
    errors.push("Only one email field is allowed");
  }
  for (const field of doc.fields) {
    if (!field.label.trim()) errors.push(`Field ${field.kind} needs a label`);
    if (field.kind === "custom" && !field.customKey?.trim()) {
      errors.push("Custom fields require a key");
    }
  }
  if (doc.settings.doubleOptIn && !doc.settings.confirmationEmailSubject.trim()) {
    errors.push("Confirmation email subject is required for double opt-in");
  }
  return errors;
}

export function moveFormField(fields: SignupFormField[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= fields.length || to >= fields.length) return fields;
  const next = [...fields];
  const [item] = next.splice(from, 1);
  if (!item) return fields;
  next.splice(to, 0, item);
  return next;
}
