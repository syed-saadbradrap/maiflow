import { createVerify, X509Certificate } from "node:crypto";
import { ValidationError } from "@/lib/errors";

type SnsEnvelope = {
  Type?: string;
  MessageId?: string;
  TopicArn?: string;
  Subject?: string | null;
  Message?: string;
  Timestamp?: string;
  SignatureVersion?: string;
  Signature?: string;
  SigningCertURL?: string;
  SubscribeURL?: string;
  Token?: string;
};

const CERT_CACHE = new Map<string, { pem: string; fetchedAt: number }>();
const CERT_TTL_MS = 60 * 60 * 1000;

function isAllowedCertUrl(urlString: string) {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  // SNS signing certs are hosted on Amazon S3 under sns.*.amazonaws.com
  return /^sns\.[a-z0-9-]+\.amazonaws\.com$/i.test(url.hostname);
}

function buildCanonicalString(message: SnsEnvelope) {
  const type = message.Type ?? "";
  const lines: string[] = [];
  lines.push("Message", message.Message ?? "");
  lines.push("MessageId", message.MessageId ?? "");
  if (type === "Notification" && message.Subject != null) {
    lines.push("Subject", message.Subject);
  }
  if (type === "SubscriptionConfirmation" || type === "UnsubscribeConfirmation") {
    lines.push("SubscribeURL", message.SubscribeURL ?? "");
    lines.push("Token", message.Token ?? "");
  }
  lines.push("Timestamp", message.Timestamp ?? "");
  lines.push("TopicArn", message.TopicArn ?? "");
  lines.push("Type", type);
  return `${lines.join("\n")}\n`;
}

async function fetchSigningCertPem(certUrl: string) {
  const cached = CERT_CACHE.get(certUrl);
  if (cached && Date.now() - cached.fetchedAt < CERT_TTL_MS) {
    return cached.pem;
  }
  const response = await fetch(certUrl, { redirect: "error" });
  if (!response.ok) {
    throw new ValidationError("Unable to download SNS signing certificate");
  }
  const pem = await response.text();
  if (!pem.includes("BEGIN CERTIFICATE")) {
    throw new ValidationError("SNS signing certificate payload is invalid");
  }
  CERT_CACHE.set(certUrl, { pem, fetchedAt: Date.now() });
  return pem;
}

/**
 * Verify an Amazon SNS message signature (SignatureVersion 1 = SHA1withRSA).
 * See: https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html
 */
export async function verifySnsMessageSignature(rawBody: string) {
  const message = JSON.parse(rawBody) as SnsEnvelope;
  if (!message.Signature || !message.SigningCertURL || !message.SignatureVersion) {
    throw new ValidationError("SNS message is missing signature fields");
  }
  if (message.SignatureVersion !== "1") {
    throw new ValidationError(`Unsupported SNS SignatureVersion: ${message.SignatureVersion}`);
  }
  if (!isAllowedCertUrl(message.SigningCertURL)) {
    throw new ValidationError("SNS SigningCertURL host is not allowed");
  }

  const pem = await fetchSigningCertPem(message.SigningCertURL);
  // Ensure the cert parses (throws if corrupt)
  // eslint-disable-next-line no-new
  new X509Certificate(pem);

  const verifier = createVerify("RSA-SHA1");
  verifier.update(buildCanonicalString(message), "utf8");
  const valid = verifier.verify(pem, message.Signature, "base64");
  if (!valid) {
    throw new ValidationError("SNS signature verification failed");
  }

  return message;
}
