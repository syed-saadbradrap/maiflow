/**
 * Interpret a `datetime-local` value (YYYY-MM-DDTHH:mm) as wall time in `timeZone`
 * and return the equivalent UTC Date.
 */
export function zonedLocalToUtc(localValue: string, timeZone: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(localValue.trim());
  if (!match) {
    const fallback = new Date(localValue);
    if (Number.isNaN(fallback.getTime())) {
      throw new Error("Invalid date/time");
    }
    return fallback;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  // Guess UTC instant, then correct by the zone offset at that instant.
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
  const offsetMs = getTimeZoneOffsetMs(utcGuess, timeZone);
  const adjusted = utcGuess - offsetMs;

  // Re-check offset in case we crossed a DST boundary.
  const offsetMs2 = getTimeZoneOffsetMs(adjusted, timeZone);
  return new Date(utcGuess - offsetMs2);
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = dtf.formatToParts(new Date(utcMs));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") === 24 ? 0 : get("hour"),
    get("minute"),
    get("second"),
  );

  return asUtc - utcMs;
}
