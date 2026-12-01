/**
 * energyColor — the single mapping from an energy step to the pastel surface
 * colour used on plan cards, activity tiles and the toolbox prediction tint.
 *
 * Product contract: activity colours are NOT chosen by hand any more. Green
 * means the activity charges the child, red means it drains, neutral stays
 * white. The glyph (++ / − / −−−) always travels with the colour, so meaning is
 * never carried by colour alone.
 *
 * Keep this file React-free and dependency-free.
 */

import { type EnergyStep } from "./impactScale";

export type EnergyTone = "charge" | "neutral" | "drain";

export function toneFromStep(step: EnergyStep): EnergyTone {
  if (step === "charge1" || step === "charge2") return "charge";
  if (step === "neutral") return "neutral";
  return "drain";
}

export function toneFromDelta(delta: number | null | undefined): EnergyTone {
  if (delta == null || !Number.isFinite(delta)) return "neutral";
  if (delta > 0) return "charge";
  if (delta < 0) return "drain";
  return "neutral";
}

/** Card / tile surface classes per tone (light + dark). */
export const ENERGY_TONE_SURFACE: Record<EnergyTone, string> = {
  charge: "!bg-emerald-100",
  neutral: "!bg-white",
  drain: "!bg-rose-100",
};

/** Softer variant for drawer headers, where the tint sits behind text. */
export const ENERGY_TONE_HEADER: Record<EnergyTone, string> = {
  charge: "bg-emerald-100/70",
  neutral: "bg-white/70",
  drain: "bg-rose-100/70",
};

/** Very low opacity wash behind the toolbox energy segments. */
export const ENERGY_TONE_WASH: Record<EnergyTone, string> = {
  charge: "bg-emerald-300/25",
  neutral: "bg-transparent",
  drain: "bg-rose-300/25",
};

/**
 * Chip / filter-tag colours per tone.
 *
 * These sit on white pastel cards and on the white toolbox, so they are
 * deliberately DARK with white glyphs — the pale variants were unreadable.
 * Neutral is dark blue (not white) for the same reason.
 */
export const ENERGY_TONE_CHIP: Record<EnergyTone, string> = {
  charge: "bg-emerald-700 text-white",
  neutral: "bg-sky-800 text-white",
  drain: "bg-rose-700 text-white",
};

/**
 * Resting state for filter pills: a pale tint with coloured text, so an
 * inactive row reads as calm. Selection is expressed by switching to the
 * saturated ENERGY_TONE_CHIP — never by an outline ring.
 */
export const ENERGY_TONE_CHIP_SOFT: Record<EnergyTone, string> = {
  charge: "bg-emerald-100 text-emerald-800 hover:bg-emerald-200",
  neutral: "bg-sky-100 text-sky-800 hover:bg-sky-200",
  drain: "bg-rose-100 text-rose-800 hover:bg-rose-200",
};

/**
 * The toolbox filter row shows exactly three tags — plus, neutral, minus —
 * regardless of depth. Depth stays visible on the cards and tiles.
 */
export const ENERGY_FILTER_TONES: ReadonlyArray<EnergyTone> = ["charge", "neutral", "drain"];

export const ENERGY_TONE_GLYPH: Record<EnergyTone, string> = {
  charge: "+",
  neutral: "•",
  drain: "−",
};

export function surfaceClassForDelta(delta: number | null | undefined): string {
  return ENERGY_TONE_SURFACE[toneFromDelta(delta)];
}

export function washClassForDelta(delta: number | null | undefined): string {
  return ENERGY_TONE_WASH[toneFromDelta(delta)];
}

export function chipClassForDelta(delta: number | null | undefined): string {
  return ENERGY_TONE_CHIP[toneFromDelta(delta)];
}
