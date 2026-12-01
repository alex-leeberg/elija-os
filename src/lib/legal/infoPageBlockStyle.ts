/**
 * infoPageBlockStyle — how a CMS block on `/faq` and `/about` is painted.
 *
 * The founder writes copy, not CSS. So each block carries a `slot_key` of the
 * shape `tone:icon` (e.g. `brown:bear`, `blue:device`) and this module turns it
 * into a real panel tone plus a lucide glyph. Anything unknown falls back to
 * neutral slate — a mistyped slot key must never blank a card.
 */
import {
  Baby,
  BatteryCharging,
  Brain,
  CalendarClock,
  CreditCard,
  HeartHandshake,
  Info,
  Lock,
  Microscope,
  Monitor,
  Rocket,
  Shield,
  Smartphone,
  Sparkle,
  Tablet,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { GlassPanelTone } from "@/components/ui/glass-panel";

const TONES: Record<string, GlassPanelTone> = {
  slate: "slate",
  brown: "brown",
  green: "green",
  blue: "blue",
  amber: "amber",
};

const ICONS: Record<string, LucideIcon> = {
  info: Info,
  brain: Brain,
  device: Tablet,
  tablet: Tablet,
  phone: Smartphone,
  monitor: Monitor,
  kid: Baby,
  family: Users,
  lock: Lock,
  shield: Shield,
  price: CreditCard,
  rhythm: CalendarClock,
  energy: BatteryCharging,
  science: Microscope,
  heart: HeartHandshake,
  start: Rocket,
  bear: Sparkle,
};

/** IconChip tones are a narrower set than the panel tones. */
type ChipTone = "slate" | "amber" | "brown" | "green" | "blue";

export type InfoBlockStyle = { tone: GlassPanelTone; chip: ChipTone; Icon: LucideIcon };

export function infoBlockStyle(slotKey: string | null): InfoBlockStyle {
  const [rawTone, rawIcon] = (slotKey ?? "").split(":");
  const key = (rawTone ?? "").trim();
  const chip: ChipTone =
    key === "brown" || key === "green" || key === "blue" || key === "amber" ? key : "slate";
  return {
    tone: TONES[key] ?? "slate",
    chip,
    Icon: ICONS[(rawIcon ?? "").trim()] ?? Info,
  };
}
