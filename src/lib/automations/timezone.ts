/** Compute delay until HH:mm in a given IANA timezone (today or tomorrow). */
export function delayUntilLocalTimeMs(untilTime: string, timezone: string, from = new Date()): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(untilTime.trim());
  if (!match) return 0;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return 0;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(from).map((part) => [part.type, part.value]),
  );
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const currentHour = Number(parts.hour === "24" ? "0" : parts.hour);
  const currentMinute = Number(parts.minute);

  let targetOffsetDays = 0;
  if (hour < currentHour || (hour === currentHour && minute <= currentMinute)) {
    targetOffsetDays = 1;
  }

  // Approximate by converting local wall time → UTC via iterative offset estimate.
  const guessUtc = Date.UTC(year, month - 1, day + targetOffsetDays, hour, minute, 0);
  const asLocal = formatter.formatToParts(new Date(guessUtc));
  const localMap = Object.fromEntries(asLocal.map((part) => [part.type, part.value]));
  const localHour = Number(localMap.hour === "24" ? "0" : localMap.hour);
  const localMinute = Number(localMap.minute);
  const driftMs = ((localHour - hour) * 60 + (localMinute - minute)) * 60_000;
  const target = guessUtc - driftMs;
  return Math.max(0, target - from.getTime());
}

export function localDateKey(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone || "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function isSameLocalMonthDay(
  value: Date,
  timezone: string,
  reference = new Date(),
): boolean {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone || "UTC",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(value) === fmt.format(reference);
}
