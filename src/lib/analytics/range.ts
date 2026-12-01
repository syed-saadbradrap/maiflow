export type AnalyticsPreset = "today" | "7d" | "30d" | "90d" | "custom";

export type DateRange = {
  preset: AnalyticsPreset;
  from: Date;
  to: Date;
  label: string;
};

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

export function resolveAnalyticsRange(params: {
  preset?: string | null;
  from?: string | null;
  to?: string | null;
}): DateRange {
  const now = new Date();
  const to = params.to ? endOfDay(new Date(params.to)) : endOfDay(now);
  const preset = (params.preset as AnalyticsPreset | undefined) || "30d";

  if (preset === "custom" && params.from) {
    return {
      preset: "custom",
      from: startOfDay(new Date(params.from)),
      to,
      label: "Custom range",
    };
  }

  if (preset === "today") {
    return { preset: "today", from: startOfDay(now), to: endOfDay(now), label: "Today" };
  }

  const days = preset === "7d" ? 7 : preset === "90d" ? 90 : 30;
  const from = startOfDay(now);
  from.setDate(from.getDate() - (days - 1));
  return {
    preset: preset === "7d" || preset === "90d" ? preset : "30d",
    from,
    to: endOfDay(now),
    label: `Last ${days} days`,
  };
}

export function eachDayKeys(from: Date, to: Date) {
  const keys: string[] = [];
  const cursor = startOfDay(from);
  const end = startOfDay(to);
  while (cursor <= end) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

export function dayLabel(key: string) {
  const date = new Date(`${key}T00:00:00.000Z`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
