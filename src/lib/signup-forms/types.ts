export type SignupFormFieldKind =
  | "email"
  | "first_name"
  | "last_name"
  | "phone"
  | "custom"
  | "consent";

export type SignupFormTypeValue =
  | "embedded"
  | "popup"
  | "inline"
  | "floating"
  | "landing_page";

export type SignupFormField = {
  id: string;
  kind: SignupFormFieldKind;
  label: string;
  placeholder?: string;
  required: boolean;
  customKey?: string;
  helpText?: string;
};

export type SignupFormStyle = {
  backgroundColor: string;
  textColor: string;
  labelColor: string;
  borderColor: string;
  buttonBackground: string;
  buttonTextColor: string;
  buttonLabel: string;
  borderRadius: number;
  fontFamily: string;
  fontSize: number;
  maxWidth: number;
  padding: number;
};

export type SignupFormSettings = {
  listIds: string[];
  tagIds: string[];
  source: string;
  recordConsent: boolean;
  doubleOptIn: boolean;
  confirmationEmailSubject: string;
  confirmationEmailHtml: string;
  thankYouMessage: string;
  redirectUrl: string | null;
  honeypotEnabled: boolean;
  captchaEnabled: boolean;
};

export type SignupFormDocument = {
  version: 1;
  formType: SignupFormTypeValue;
  fields: SignupFormField[];
  style: SignupFormStyle;
  settings: SignupFormSettings;
};

export const DEFAULT_FORM_STYLE: SignupFormStyle = {
  backgroundColor: "#ffffff",
  textColor: "#0f172a",
  labelColor: "#334155",
  borderColor: "#cbd5e1",
  buttonBackground: "#059669",
  buttonTextColor: "#ffffff",
  buttonLabel: "Subscribe",
  borderRadius: 10,
  fontFamily: "Georgia, 'Times New Roman', serif",
  fontSize: 16,
  maxWidth: 420,
  padding: 24,
};

export const DEFAULT_FORM_SETTINGS: SignupFormSettings = {
  listIds: [],
  tagIds: [],
  source: "signup_form",
  recordConsent: true,
  doubleOptIn: false,
  confirmationEmailSubject: "Confirm your subscription",
  confirmationEmailHtml:
    "<p>Hi {{first_name|there}},</p><p>Please confirm your subscription by clicking the link below:</p><p><a href=\"{{confirm_url}}\">Confirm subscription</a></p>",
  thankYouMessage: "Thanks for subscribing!",
  redirectUrl: null,
  honeypotEnabled: true,
  captchaEnabled: false,
};
