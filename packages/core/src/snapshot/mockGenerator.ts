/**
 * Deterministic mock health / sleep generator for the public demo.
 *
 * The public tenant NEVER sees real health data. Instead it seeds the
 * fictional "Ari, 6" profile with ~6 months of plausible-looking
 * biometrics, generated from a seeded PRNG so replays are stable.
 *
 * Pure — no Faker, no Date.now(). The tenant passes an anchor date
 * (`endsOn`) and a seed; the same inputs always yield the same output.
 */

export type MockChildProfile = {
  id: string;
  displayName: string;
  ageYears: number;
  birthDate: string; // YYYY-MM-DD
};

export type MockHealthObservation = {
  kind: "heart_rate" | "spo2" | "hrv";
  observedOn: string; // YYYY-MM-DD
  value: number;
  unit: string;
};

export type MockSleepSession = {
  night: string; // YYYY-MM-DD (start-of-night date)
  totalMinutes: number;
  remMinutes: number;
  deepMinutes: number;
  awakenings: number;
};

/** Weight / height point plotted against the KiGGS reference curves. */
export type MockGrowthPoint = {
  measuredOn: string; // YYYY-MM-DD
  ageMonths: number;
  heightCm: number;
  weightKg: number;
  bmi: number;
};

export type MockSymptomEntry = {
  loggedOn: string; // YYYY-MM-DD
  kind: "sleep_onset" | "meltdown" | "appetite" | "screen_overload" | "sensory_seeking";
  severity: 1 | 2 | 3 | 4 | 5;
  note: string;
};

export type MockDocumentStub = {
  id: string;
  title: string;
  issuedOn: string; // YYYY-MM-DD
  category: "doctor_letter" | "report" | "prescription";
  issuer: string;
  summary: string;
  /** Always null — the demo never ships a real file. */
  storagePath: null;
};

/**
 * A single intraday vital sign reading. The public demo shows the current day
 * sampled every few hours so the surface looks "live" without any real device.
 */
export type MockVitalReading = {
  /** ISO local timestamp, e.g. `2026-07-26T09:00`. */
  at: string;
  hour: number;
  heartRateBpm: number;
  spo2Percent: number;
  hrvMs: number;
  skinTempC: number;
  /** Derived regulation hint, purely cosmetic for the demo. */
  state: "calm" | "active" | "stressed";
};

export type MockDataset = {
  child: MockChildProfile;
  observations: MockHealthObservation[];
  sleep: MockSleepSession[];
  growth: MockGrowthPoint[];
  symptoms: MockSymptomEntry[];
  documents: MockDocumentStub[];
  intraday: MockVitalReading[];
};

/** Mulberry32 — 32-bit seeded PRNG. Good enough for demo-data plausibility. */
function makeRng(seed: number) {
  let state = seed >>> 0;
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export const DEMO_CHILD: MockChildProfile = {
  id: "00000000-0000-0000-0000-000000000ari",
  displayName: "Ari",
  ageYears: 7,
  // Fictional, almost eight — the demo mirrors the real-world profile the app
  // was built for. Anchored so age math is stable whenever the demo loads.
  birthDate: "2018-09-14",
};

/**
 * KiGGS-style reference medians for boys, age 5–8 (interpolated linearly
 * between whole years). Values are reference approximations used ONLY to
 * make demo curves look plausible — never for clinical interpretation.
 */
const KIGGS_BOY_MEDIAN: readonly { ageYears: number; heightCm: number; weightKg: number }[] = [
  { ageYears: 4, heightCm: 103.5, weightKg: 16.8 },
  { ageYears: 5, heightCm: 110.4, weightKg: 18.9 },
  { ageYears: 6, heightCm: 116.8, weightKg: 21.2 },
  { ageYears: 7, heightCm: 123.0, weightKg: 23.8 },
  { ageYears: 8, heightCm: 128.9, weightKg: 26.7 },
];

function kiggsMedian(ageYears: number): { heightCm: number; weightKg: number } {
  const first = KIGGS_BOY_MEDIAN[0]!;
  const last = KIGGS_BOY_MEDIAN[KIGGS_BOY_MEDIAN.length - 1]!;
  if (ageYears <= first.ageYears) return { heightCm: first.heightCm, weightKg: first.weightKg };
  if (ageYears >= last.ageYears) return { heightCm: last.heightCm, weightKg: last.weightKg };
  for (let i = 0; i < KIGGS_BOY_MEDIAN.length - 1; i += 1) {
    const a = KIGGS_BOY_MEDIAN[i]!;
    const b = KIGGS_BOY_MEDIAN[i + 1]!;
    if (ageYears >= a.ageYears && ageYears <= b.ageYears) {
      const t = (ageYears - a.ageYears) / (b.ageYears - a.ageYears);
      return {
        heightCm: a.heightCm + (b.heightCm - a.heightCm) * t,
        weightKg: a.weightKg + (b.weightKg - a.weightKg) * t,
      };
    }
  }
  return { heightCm: last.heightCm, weightKg: last.weightKg };
}

function ageYearsAt(birthDate: string, on: string): number {
  const birth = new Date(`${birthDate}T00:00:00.000Z`).getTime();
  const at = new Date(`${on}T00:00:00.000Z`).getTime();
  return (at - birth) / (365.2425 * 24 * 60 * 60 * 1000);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Growth curve points, roughly one per quarter, tracking slightly below
 * the KiGGS median (Elija's demo child is a lean 6-year-old) with a small
 * seeded jitter so the chart is not a straight line.
 */
export function generateMockGrowthPoints(opts: {
  endsOn: string;
  months?: number; // default 24
  seed?: number;
  child?: MockChildProfile;
}): MockGrowthPoint[] {
  const months = opts.months ?? 24;
  const child = opts.child ?? DEMO_CHILD;
  const rng = makeRng((opts.seed ?? 0xe71a) ^ 0x6a0f);
  const end = new Date(`${opts.endsOn}T00:00:00.000Z`);
  const points: MockGrowthPoint[] = [];

  for (let offset = months; offset >= 0; offset -= 3) {
    const day = new Date(end);
    day.setUTCMonth(day.getUTCMonth() - offset);
    const measuredOn = formatDate(day);
    const ageYears = ageYearsAt(child.birthDate, measuredOn);
    if (ageYears <= 0) continue;
    const median = kiggsMedian(ageYears);
    // Consistently ~3% below median height, ~8% below median weight.
    const heightCm = round1(median.heightCm * 0.97 + (rng() - 0.5) * 0.8);
    const weightKg = round1(median.weightKg * 0.92 + (rng() - 0.5) * 0.5);
    const bmi = round1(weightKg / (heightCm / 100) ** 2);
    points.push({
      measuredOn,
      ageMonths: Math.round(ageYears * 12),
      heightCm,
      weightKg,
      bmi,
    });
  }

  return points;
}

const SYMPTOM_TEMPLATES: readonly { kind: MockSymptomEntry["kind"]; note: string }[] = [
  {
    kind: "sleep_onset",
    note: "Einschlafen dauerte 1h50: Licht, Geräusche, Gedankenkreisen. Gewichtsdecke + immer dieselbe Playlist halfen erst gegen 22:40.",
  },
  {
    kind: "sleep_onset",
    note: "Um 2:10 wach, danach zwei Stunden im Elternbett. Morgens kaum weckbar, Schulweg war entsprechend schwer.",
  },
  {
    kind: "meltdown",
    note: "Overload nach dem Supermarkt (Licht + Lautsprecher). 25 Minuten Meltdown im Auto, danach 40 Minuten Safe Space mit Kopfhörern.",
  },
  {
    kind: "meltdown",
    note: "Unangekündigter Lehrerwechsel in Stunde 3 — Shutdown, kein Sprechen bis zum Nachmittag. Visueller Plan war nicht aktualisiert.",
  },
  {
    kind: "meltdown",
    note: "Übergang Spielplatz → Heimweg ohne Vorwarnung: Schreien, Weglaufimpuls. Mit 5-Minuten-Timer beim zweiten Versuch okay.",
  },
  {
    kind: "appetite",
    note: "Nur Safe Foods akzeptiert (Nudeln trocken, Toast ohne Rand). Warmes Mittagessen in der Schule wieder verweigert.",
  },
  {
    kind: "appetite",
    note: "Neue Textur (Reis) führte zu Würgen. Danach Rückzug; Abendessen dafür doppelte Portion Safe Food.",
  },
  {
    kind: "screen_overload",
    note: "Nach 45 Minuten Tablet stark aufgedreht, Übergang zum Abendritual nur mit Timer + Sanduhr machbar.",
  },
  {
    kind: "screen_overload",
    note: "YouTube-Autoplay ohne Ende — Abbruch führte zu Tränen. Regel „ein Video, dann Deckel drauf“ neu visualisiert.",
  },
  {
    kind: "sensory_seeking",
    note: "Sehr hoher Bewegungsdrang: 30 Minuten Trampolin und Druckspiele, danach deutlich regulierter und ansprechbar.",
  },
  {
    kind: "sensory_seeking",
    note: "Kaubedürfnis den ganzen Tag (Kragen, Ärmel). Kauanhänger angeboten, half in der Schule etwa zwei Stunden.",
  },
  {
    kind: "sensory_seeking",
    note: "Barfuß draußen und Schaukeln gesucht; danach ruhigere Einschlafphase als an Tagen ohne Bewegung.",
  },
];

/** A handful of plausible logbook/symptom entries, seeded and stable. */
export function generateMockSymptomEntries(opts: {
  endsOn: string;
  days?: number; // window to spread entries across, default 90
  count?: number; // default 16
  seed?: number;
}): MockSymptomEntry[] {
  const days = opts.days ?? 90;
  const count = opts.count ?? 16;
  const rng = makeRng((opts.seed ?? 0xe71a) ^ 0x51c7);
  const end = new Date(`${opts.endsOn}T00:00:00.000Z`);
  const entries: MockSymptomEntry[] = [];

  for (let i = 0; i < count; i += 1) {
    const template = SYMPTOM_TEMPLATES[Math.floor(rng() * SYMPTOM_TEMPLATES.length)]!;
    const dayOffset = Math.floor(rng() * days);
    const severity = (1 + Math.floor(rng() * 5)) as MockSymptomEntry["severity"];
    entries.push({
      loggedOn: formatDate(addDays(end, -dayOffset)),
      kind: template.kind,
      severity,
      note: template.note,
    });
  }

  // Newest first, deterministic tiebreak by kind.
  entries.sort((a, b) =>
    a.loggedOn === b.loggedOn ? a.kind.localeCompare(b.kind) : a.loggedOn < b.loggedOn ? 1 : -1,
  );
  return entries;
}

const DOCUMENT_TEMPLATES: readonly Omit<MockDocumentStub, "issuedOn" | "storagePath">[] = [
  {
    id: "demo-doc-0001",
    title: "Arztbrief — Sozialpädiatrisches Zentrum",
    category: "doctor_letter",
    issuer: "SPZ Musterstadt (Beispiel)",
    summary:
      "Beispielbefund: Autismus-Spektrum-Störung (F84.0) bestätigt, ausgeprägte Reizoffenheit. Empfehlung: visuell strukturierter Tagesplan, angekündigte Übergänge, Reizreduktion im Klassenraum.",
  },
  {
    id: "demo-doc-0002",
    title: "Arztbrief — Kinderneurologie / Schlafambulanz",
    category: "doctor_letter",
    issuer: "Dr. Beispiel, Kinderneurologie",
    summary:
      "Beispielbefund: Ein- und Durchschlafstörung, Einschlaflatenz regelmäßig > 60 Minuten. Empfehlung: feste Abendroutine, Schlafprotokoll über 4 Wochen, Melatonin-Verlaufskontrolle.",
  },
  {
    id: "demo-doc-0003",
    title: "Förderbericht — Ergotherapie",
    category: "report",
    issuer: "Praxis Beispiel Ergotherapie",
    summary:
      "Beispielbericht: sensorische Integration, hoher propriozeptiver Bedarf. Fortschritte bei Übergängen zwischen Aktivitäten; Bewegungspausen als Regulationsanker etabliert.",
  },
  {
    id: "demo-doc-0004",
    title: "Schulbericht — Nachteilsausgleich",
    category: "report",
    issuer: "Grundschule Beispielstadt",
    summary:
      "Beispielbericht: Pausenraum ohne Lärm, Kopfhörer erlaubt, schriftliche Ankündigung von Stundenplanänderungen, verlängerte Bearbeitungszeit.",
  },
  {
    id: "demo-doc-0005",
    title: "Verordnung — Logopädie (Fortführung)",
    category: "prescription",
    issuer: "Kinderarztpraxis Beispiel",
    summary:
      "Beispielverordnung: 10 Einheiten Logopädie zur pragmatischen Kommunikation und Unterstützung der Kommunikationskarten.",
  },
];

/** Fake document stubs (default 5). No files, no storage paths — metadata only. */
export function generateMockDocumentStubs(opts: {
  endsOn: string;
  count?: number; // default 5, clamped to the template pool
}): MockDocumentStub[] {
  const count = Math.max(1, Math.min(opts.count ?? 5, DOCUMENT_TEMPLATES.length));
  const end = new Date(`${opts.endsOn}T00:00:00.000Z`);
  return DOCUMENT_TEMPLATES.slice(0, count).map((template, index) => ({
    ...template,
    // Spread ~4 months apart, newest first.
    issuedOn: formatDate(addDays(end, -(30 + index * 120))),
    storagePath: null,
  }));
}

/**
 * Intraday vitals for the anchor day, one reading every `everyHours` hours
 * (default 3). Deterministic per (date, seed) — reloading the demo replays the
 * same "live" day instead of jittering.
 */
export function generateMockIntradayVitals(opts: {
  on: string; // YYYY-MM-DD
  everyHours?: number; // default 3
  seed?: number;
}): MockVitalReading[] {
  const step = Math.max(1, Math.min(opts.everyHours ?? 3, 12));
  // Seed folds in the date so each demo day differs but replays identically.
  const dateSeed = Number(opts.on.replace(/-/g, "")) % 1_000_003;
  const rng = makeRng(((opts.seed ?? 0xe71a) ^ 0x2f31 ^ dateSeed) >>> 0);
  const readings: MockVitalReading[] = [];

  for (let hour = 6; hour < 24; hour += step) {
    // Awake hours run hotter; late evening winds down.
    const daytime = hour >= 8 && hour <= 18;
    const evening = hour >= 20;
    const base = evening ? 78 : daytime ? 96 : 86;
    const heartRateBpm = Math.round(base + (rng() - 0.5) * 14);
    const spo2Percent = Math.round(96 + rng() * 3);
    const hrvMs = Math.round((evening ? 68 : 54) + (rng() - 0.5) * 18);
    const skinTempC = round1(36.2 + rng() * 0.7);
    const state: MockVitalReading["state"] =
      heartRateBpm >= 102 ? "stressed" : heartRateBpm >= 90 ? "active" : "calm";
    readings.push({
      at: `${opts.on}T${String(hour).padStart(2, "0")}:00`,
      hour,
      heartRateBpm,
      spo2Percent,
      hrvMs,
      skinTempC,
      state,
    });
  }

  return readings;
}

export function generateMockDataset(opts: {
  endsOn: string; // YYYY-MM-DD
  days?: number; // default 180 (~6 months)
  seed?: number; // default 0xE71A (deterministic)
}): MockDataset {
  const days = opts.days ?? 180;
  const seed = opts.seed ?? 0xe71a;
  const rng = makeRng(seed);
  const end = new Date(`${opts.endsOn}T00:00:00.000Z`);

  const observations: MockHealthObservation[] = [];
  const sleep: MockSleepSession[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = addDays(end, -offset);
    const dayStr = formatDate(day);

    // Resting HR wanders around 88 bpm with ±10 bpm plausibility.
    const hr = Math.round(88 + (rng() - 0.5) * 20);
    // SpO2 stays in a tight healthy band.
    const spo2 = Math.round(96 + rng() * 3);
    // HRV drifts around 60ms.
    const hrv = Math.round(60 + (rng() - 0.5) * 24);

    observations.push({ kind: "heart_rate", observedOn: dayStr, value: hr, unit: "bpm" });
    observations.push({ kind: "spo2", observedOn: dayStr, value: spo2, unit: "%" });
    observations.push({ kind: "hrv", observedOn: dayStr, value: hrv, unit: "ms" });

    // ~10h ± 45min total, with plausible REM/deep splits.
    const total = Math.round(600 + (rng() - 0.5) * 90);
    const rem = Math.round(total * (0.18 + rng() * 0.06));
    const deep = Math.round(total * (0.15 + rng() * 0.05));
    const awakenings = Math.round(rng() * 3);
    sleep.push({
      night: dayStr,
      totalMinutes: total,
      remMinutes: rem,
      deepMinutes: deep,
      awakenings,
    });
  }

  return {
    child: DEMO_CHILD,
    observations,
    sleep,
    growth: generateMockGrowthPoints({ endsOn: opts.endsOn, seed }),
    symptoms: generateMockSymptomEntries({ endsOn: opts.endsOn, seed }),
    documents: generateMockDocumentStubs({ endsOn: opts.endsOn }),
    intraday: generateMockIntradayVitals({ on: opts.endsOn, seed }),
  };
}
