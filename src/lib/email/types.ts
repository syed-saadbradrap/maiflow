export type EmailAddress = {
  name?: string;
  email: string;
};

export type EmailMessage = {
  to: EmailAddress;
  from: EmailAddress;
  replyTo?: EmailAddress;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
  tags?: Record<string, string>;
  idempotencyKey?: string;
};

export type SendEmailResult = {
  success: boolean;
  messageId?: string;
  accepted?: boolean;
  errorCode?: string;
  errorMessage?: string;
  retryable?: boolean;
};

export type ProviderTestResult = {
  ok: boolean;
  message: string;
};

export interface EmailProvider {
  readonly type: "development" | "smtp" | "ses";
  send(message: EmailMessage): Promise<SendEmailResult>;
  testConnection(): Promise<ProviderTestResult>;
}
