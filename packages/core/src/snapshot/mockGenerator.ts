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

export type MockDataset = {
  child: MockChildProfile;
  observations: MockHealthObservation[];
  sleep: MockSleepSession[];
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
  ageYears: 6,
  // Fictional; anchored so age math is stable when the demo loads on any date.
  birthDate: "2019-04-12",
};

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

  return { child: DEMO_CHILD, observations, sleep };
}
