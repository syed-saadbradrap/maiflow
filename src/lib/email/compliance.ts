import { personalizeTemplate } from "@/lib/email/personalize";

export function appendComplianceFooter(params: {
  html: string;
  unsubscribeUrl: string;
  mailingAddress: string;
  companyName?: string | null;
}) {
  const footer = `
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:32px 0 16px;" />
    <p style="font-size:12px;line-height:1.5;color:#64748b;">
      ${params.companyName ? `${params.companyName}<br/>` : ""}
      ${params.mailingAddress}<br/>
      <a href="${params.unsubscribeUrl}" style="color:#059669;">Unsubscribe</a>
    </p>
  `;

  if (params.html.includes("</body>")) {
    return params.html.replace("</body>", `${footer}</body>`);
  }
  return `${params.html}${footer}`;
}

export function buildListUnsubscribeHeaders(unsubscribeUrl: string) {
  return {
    "List-Unsubscribe": `<${unsubscribeUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export function ensureUnsubscribeTokenPresent(html: string) {
  return html.includes("{{unsubscribe_url}}")
    ? html
    : `${html}\n<p><a href="{{unsubscribe_url}}">Unsubscribe</a></p>`;
}

export function renderMarketingEmail(params: {
  html: string;
  context: Record<string, string | null | undefined>;
  unsubscribeUrl: string;
  mailingAddress: string;
  companyName?: string | null;
}) {
  const withToken = ensureUnsubscribeTokenPresent(params.html);
  const personalized = personalizeTemplate(withToken, {
    ...params.context,
    unsubscribe_url: params.unsubscribeUrl,
    mailing_address: params.mailingAddress,
  });
  return appendComplianceFooter({
    html: personalized,
    unsubscribeUrl: params.unsubscribeUrl,
    mailingAddress: params.mailingAddress,
    companyName: params.companyName,
  });
}
