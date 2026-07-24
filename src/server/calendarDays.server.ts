/**
 * calendarDays.server.ts — fetch + cache public/school holidays in
 * `public.calendar_days`. Default region: DE-BY (Bavaria).
 *
 * Upstream: openholidaysapi.org — open data, no auth required.
 *   /PublicHolidays?countryIsoCode=DE&subdivisionCode=DE-BY&...
 *   /SchoolHolidays?countryIsoCode=DE&subdivisionCode=DE-BY&...
 *
 * Idempotent: upserts on `(region_code, date, kind)`. Safe to re-run.
 *
 * Used by:
 *   - `src/routes/api/public/cron/holiday-sync.ts` (daily cron)
 *   - Bootstrap script during the deterministic-engine rollout.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const OPEN_HOLIDAYS_BASE = "https://openholidaysapi.org";

type RawHoliday = {
  id?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD inclusive
  name?: Array<{ language: string; text: string }>;
  type?: string;
};

export type SyncHolidaysResult = {
  regionCode: string;
  publicFetched: number;
  schoolFetched: number;
  rowsUpserted: number;
  from: string;
  to: string;
};

function pickName(raw: RawHoliday | undefined): string | null {
  if (!raw?.name?.length) return null;
  return (
    raw.name.find((n) => n.language?.toUpperCase() === "DE")?.text ??
    raw.name.find((n) => n.language?.toUpperCase() === "EN")?.text ??
    raw.name[0]?.text ??
    null
  );
}

/** Iterate every date in [start, end] inclusive (YYYY-MM-DD strings). */
function* eachDateInclusive(startIso: string, endIso: string): Generator<string> {
  const start = new Date(`${startIso}T12:00:00Z`);
  const end = new Date(`${endIso}T12:00:00Z`);
  for (
    let d = start;
    d.getTime() <= end.getTime();
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    yield d.toISOString().slice(0, 10);
  }
}

async function fetchHolidaysSlice(
  kindPath: "PublicHolidays" | "SchoolHolidays",
  countryCode: string,
  subdivisionCode: string,
  fromIso: string,
  toIso: string,
): Promise<RawHoliday[]> {
  const url =
    `${OPEN_HOLIDAYS_BASE}/${kindPath}` +
    `?countryIsoCode=${encodeURIComponent(countryCode)}` +
    `&subdivisionCode=${encodeURIComponent(subdivisionCode)}` +
    `&languageIsoCode=DE` +
    `&validFrom=${fromIso}` +
    `&validTo=${toIso}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(
      `openholidaysapi ${kindPath} ${res.status}: ${(await res.text()).slice(0, 200)}`,
    );
  }
  return (await res.json()) as RawHoliday[];
}

type UpsertRow = {
  region_code: string;
  date: string;
  kind: "public_holiday" | "school_holiday";
  name: string | null;
  source: string;
  payload: Record<string, unknown>;
  fetched_at: string;
  is_deleted: boolean;
};

function expandToRows(
  raws: RawHoliday[],
  regionCode: string,
  kind: "public_holiday" | "school_holiday",
): UpsertRow[] {
  const rows: UpsertRow[] = [];
  const nowIso = new Date().toISOString();
  for (const raw of raws) {
    if (!raw.startDate || !raw.endDate) continue;
    const name = pickName(raw);
    for (const d of eachDateInclusive(raw.startDate, raw.endDate)) {
      rows.push({
        region_code: regionCode,
        date: d,
        kind,
        name,
        source: "openholidaysapi",
        payload: raw as Record<string, unknown>,
        fetched_at: nowIso,
        is_deleted: false,
      });
    }
  }
  return rows;
}

/**
 * Pull holidays from openholidaysapi for `regionCode` covering [fromIso, toIso]
 * and upsert them into `calendar_days`. Returns counters for the cron log.
 *
 * `regionCode` format: ISO 3166-2 (e.g. `DE-BY`). Country is derived as the
 * first 2 chars.
 */
export async function syncHolidaysForRegion(
  regionCode: string,
  fromIso: string,
  toIso: string,
): Promise<SyncHolidaysResult> {
  const countryCode = regionCode.slice(0, 2).toUpperCase();
  const subdivisionCode = regionCode;

  const [publicHolidays, schoolHolidays] = await Promise.all([
    fetchHolidaysSlice("PublicHolidays", countryCode, subdivisionCode, fromIso, toIso),
    fetchHolidaysSlice("SchoolHolidays", countryCode, subdivisionCode, fromIso, toIso),
  ]);

  const rows: UpsertRow[] = [
    ...expandToRows(publicHolidays, regionCode, "public_holiday"),
    ...expandToRows(schoolHolidays, regionCode, "school_holiday"),
  ];

  if (rows.length === 0) {
    return {
      regionCode,
      publicFetched: publicHolidays.length,
      schoolFetched: schoolHolidays.length,
      rowsUpserted: 0,
      from: fromIso,
      to: toIso,
    };
  }

  const client = supabaseAdmin as any;
  // Chunked upserts — Postgres limits are generous, but stay polite.
  const CHUNK = 500;
  let upserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const { error } = await client
      .from("calendar_days")
      .upsert(slice, { onConflict: "region_code,date,kind" });
    if (error) {
      throw new Error(`calendar_days-upsert-failed: ${error.message}`);
    }
    upserted += slice.length;
  }

  return {
    regionCode,
    publicFetched: publicHolidays.length,
    schoolFetched: schoolHolidays.length,
    rowsUpserted: upserted,
    from: fromIso,
    to: toIso,
  };
}
