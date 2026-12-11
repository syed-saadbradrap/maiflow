export type DeviceClass = "mobile" | "tablet" | "desktop" | "bot" | "unknown";

export type ParsedUserAgent = {
  device: DeviceClass;
  client: string;
};

/** Lightweight UA parse for engagement analytics (no extra dependencies). */
export function parseUserAgent(userAgent?: string | null): ParsedUserAgent {
  if (!userAgent?.trim()) {
    return { device: "unknown", client: "Unknown" };
  }
  const ua = userAgent;

  if (/GoogleImageProxy|YahooMailProxy|ApplePrivacy|bot|crawler|spider|preview/i.test(ua)) {
    return { device: "bot", client: "Privacy proxy / bot" };
  }

  const device: DeviceClass = /iPad|Tablet|PlayBook/i.test(ua)
    ? "tablet"
    : /Mobile|Android.*Mobile|iPhone|iPod|webOS|BlackBerry|IEMobile/i.test(ua)
      ? "mobile"
      : /Android|Windows|Macintosh|Linux|CrOS/i.test(ua)
        ? "desktop"
        : "unknown";

  let client = "Other";
  if (/Edg\//i.test(ua)) client = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) client = "Opera";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) client = "Chrome";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) client = "Safari";
  else if (/Firefox\//i.test(ua)) client = "Firefox";
  else if (/Thunderbird/i.test(ua)) client = "Thunderbird";
  else if (/Outlook/i.test(ua)) client = "Outlook";
  else if (/Apple Mail|Macintosh.*Mail/i.test(ua)) client = "Apple Mail";
  else if (/GoogleImageProxy/i.test(ua)) client = "Gmail proxy";

  return { device, client };
}
