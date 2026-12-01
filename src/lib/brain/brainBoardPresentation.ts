export type LocalizedAgentCopy = {
  title: string;
  description: string | null;
  responsibility: string;
};

type AgentCopySource = {
  title: string;
  titleEn: string | null;
  description: string | null;
  descriptionEn: string | null;
  whyItMatters: string | null;
  whyItMattersEn: string | null;
  isLlm: boolean;
};

export type TranslationDescriptor = {
  key: string;
  values?: Record<string, string | number>;
};

export function isGermanLocale(language: string): boolean {
  return (language || "de").toLowerCase().startsWith("de");
}

export function localizedAgentCopy(
  module: AgentCopySource,
  language: string,
  fallback: { title: string; llm: string; deterministic: string },
): LocalizedAgentCopy {
  const isGerman = isGermanLocale(language);
  return {
    title: (isGerman ? module.title : module.titleEn) || fallback.title,
    description: (isGerman ? module.description : module.descriptionEn) || null,
    responsibility:
      (isGerman ? module.whyItMatters : module.whyItMattersEn) ||
      (module.isLlm ? fallback.llm : fallback.deterministic),
  };
}

export function runStatusDescriptor(status: string | null): TranslationDescriptor {
  const normalized = status?.trim().toLowerCase();
  if (!normalized) return { key: "brainboard:runStatus.never" };
  if (["success", "succeeded", "ok", "healthy"].includes(normalized)) {
    return { key: "brainboard:runStatus.success" };
  }
  if (["running", "started", "in_progress", "processing"].includes(normalized)) {
    return { key: "brainboard:runStatus.running" };
  }
  if (["failed", "error", "timeout", "timed_out"].includes(normalized)) {
    return { key: "brainboard:runStatus.failed" };
  }
  if (["skipped", "cancelled", "canceled"].includes(normalized)) {
    return { key: "brainboard:runStatus.skipped" };
  }
  if (["paused", "disabled"].includes(normalized)) {
    return { key: "brainboard:runStatus.paused" };
  }
  return { key: "brainboard:runStatus.unknown" };
}

export function scheduleDescriptor(cron: string | null): TranslationDescriptor {
  if (!cron?.trim()) return { key: "brainboard:schedule.onDemand" };
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return { key: "brainboard:schedule.automatic" };
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
  if (dayOfMonth !== "*" || month !== "*") return { key: "brainboard:schedule.automatic" };

  if (minute === "*" && hour === "*" && dayOfWeek === "*") {
    return { key: "brainboard:schedule.everyMinute" };
  }
  const minuteInterval = minute?.match(/^\*\/(\d+)$/);
  if (minuteInterval && hour === "*" && dayOfWeek === "*") {
    return { key: "brainboard:schedule.everyMinutes", values: { count: Number(minuteInterval[1]) } };
  }
  const hourInterval = hour?.match(/^\*\/(\d+)$/);
  if (minute === "0" && hourInterval && dayOfWeek === "*") {
    return { key: "brainboard:schedule.everyHours", values: { count: Number(hourInterval[1]) } };
  }
  const hourRange = hour?.match(/^(\d{1,2})-(\d{1,2})$/);
  if (minute === "0" && hourRange && dayOfWeek === "*") {
    return {
      key: "brainboard:schedule.hourlyBetween",
      values: { from: `${hourRange[1].padStart(2, "0")}:00`, to: `${hourRange[2].padStart(2, "0")}:00` },
    };
  }
  if (/^\d{1,2}$/.test(minute || "") && hour === "*" && dayOfWeek === "*") {
    return { key: "brainboard:schedule.hourlyAt", values: { minute: String(minute).padStart(2, "0") } };
  }
  if (/^\d{1,2}$/.test(minute || "") && /^\d{1,2}$/.test(hour || "")) {
    const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    if (dayOfWeek === "*") return { key: "brainboard:schedule.dailyAt", values: { time } };
    if (/^[0-6]$/.test(dayOfWeek || "")) {
      return { key: `brainboard:schedule.weeklyAt${dayOfWeek}`, values: { time } };
    }
  }
  return { key: "brainboard:schedule.automatic" };
}

export function formatBerlinDateTime(iso: string | null, language: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(isGermanLocale(language) ? "de-DE" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  }).format(date);
}
function berlinOffsetMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
}

function cronFieldMatches(field: string, value: number): boolean {
  return field.split(",").some((part) => {
    if (part === "*") return true;
    const step = part.match(/^(\*|\d+-\d+)\/(\d+)$/);
    if (step) {
      const [from, to] = step[1] === "*" ? [0, 59] : step[1].split("-").map(Number);
      return value >= from && value <= to && (value - from) % Number(step[2]) === 0;
    }
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) return value >= Number(range[1]) && value <= Number(range[2]);
    return /^\d+$/.test(part) && Number(part) === value;
  });
}

/** Next run of a 5-field cron, read in Berlin time. Null if unknown or > 8 days away. */
export function nextRunAt(cron: string | null, now: Date = new Date()): Date | null {
  const parts = cron?.trim().split(/\s+/);
  if (!parts || parts.length !== 5) return null;
  const [mi, h, dom, mon, dow] = parts;
  const offset = berlinOffsetMinutes(now);
  const start = Math.floor(now.getTime() / 60000) + 1;
  for (let m = start; m < start + 8 * 24 * 60; m += 1) {
    const wall = new Date((m + offset) * 60000);
    if (
      cronFieldMatches(mi, wall.getUTCMinutes()) &&
      cronFieldMatches(h, wall.getUTCHours()) &&
      cronFieldMatches(dom, wall.getUTCDate()) &&
      cronFieldMatches(mon, wall.getUTCMonth() + 1) &&
      cronFieldMatches(dow, wall.getUTCDay())
    ) return new Date(m * 60000);
  }
  return null;
}

/** Short relative duration like "31 Min." / "3 Std." / "2 Tagen" for "vor …". */
export function relativeSince(iso: string | null, language: string, now: Date = new Date()): string | null {
  if (!iso) return null;
  const diff = now.getTime() - new Date(iso).getTime();
  if (Number.isNaN(diff) || diff < 0) return null;
  const de = isGermanLocale(language);
  const min = Math.floor(diff / 60000);
  if (min < 1) return de ? "weniger als 1 Min." : "less than 1 min";
  if (min < 60) return de ? `${min} Min.` : `${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return de ? `${hours} Std.` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return de ? `${days} ${days === 1 ? "Tag" : "Tagen"}` : `${days} ${days === 1 ? "day" : "days"}`;
}
