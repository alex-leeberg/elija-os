import type { ComponentType } from "react";
import {
  Activity,
  AlarmClock,
  Apple,
  Baby,
  Bath,
  Bed,
  Bike,
  Bird,
  Blocks,
  Book,
  BookOpen,
  Brush,
  Bus,
  Cake,
  Calendar,
  Camera,
  Car,
  Cat,
  Check,
  Clock,
  Cloud,
  Coffee,
  Cookie,
  Dices,
  Dog,
  Drum,
  Dumbbell,
  Film,
  Fish,
  Flower,
  Footprints,
  Gamepad2,
  Gift,
  GraduationCap,
  Guitar,
  Hand,
  Headphones,
  Heart,
  Home,
  Image as ImageIcon,
  Leaf,
  List,
  MapPin,
  MessageCircle,
  Milk,
  Minus,
  Moon,
  Music,
  Palette,
  PartyPopper,
  Pencil,
  Phone,
  Pill,
  Plane,
  Plus,
  RefreshCw,
  Puzzle,
  School,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  ShowerHead,
  Smile,
  Soup,
  Sparkles,
  Star,
  Stethoscope,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Timer,
  Train,
  Trash,
  TreePine,
  Trophy,
  Tv,
  User,
  Users,
  Utensils,
  Volume2,
  Wrench,
  X,
  type LucideProps,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { ICON_CATALOG } from "@/components/admin/iconCatalog";

/**
 * Static allowlist mapping kebab-case names (stored in DB) to Lucide icon
 * components. We import these eagerly because the package has no `exports`
 * map and the subpath import (`lucide-react/dynamicIconImports`) fails under
 * the TanStack Start Worker SSR runtime. Eager import is fine — each icon is
 * a tiny SVG and tree-shaking keeps only what we list here.
 */
const ICON_MAP = {
  coffee: Coffee,
  utensils: Utensils,
  apple: Apple,
  cookie: Cookie,
  soup: Soup,
  milk: Milk,
  bed: Bed,
  moon: Moon,
  sun: Sun,
  sunrise: Sunrise,
  sunset: Sunset,
  cloud: Cloud,
  book: Book,
  "book-open": BookOpen,
  "graduation-cap": GraduationCap,
  pencil: Pencil,
  brush: Brush,
  palette: Palette,
  music: Music,
  headphones: Headphones,
  guitar: Guitar,
  drum: Drum,
  "gamepad-2": Gamepad2,
  puzzle: Puzzle,
  dices: Dices,
  blocks: Blocks,
  bath: Bath,
  "shower-head": ShowerHead,
  hand: Hand,
  smile: Smile,
  heart: Heart,
  star: Star,
  sparkles: Sparkles,
  flower: Flower,
  "tree-pine": TreePine,
  leaf: Leaf,
  car: Car,
  bike: Bike,
  bus: Bus,
  train: Train,
  plane: Plane,
  footprints: Footprints,
  "map-pin": MapPin,
  home: Home,
  school: School,
  "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag,
  gift: Gift,
  "party-popper": PartyPopper,
  cake: Cake,
  shirt: Shirt,
  pill: Pill,
  stethoscope: Stethoscope,
  thermometer: Thermometer,
  activity: Activity,
  dumbbell: Dumbbell,
  trophy: Trophy,
  tv: Tv,
  film: Film,
  camera: Camera,
  image: ImageIcon,
  phone: Phone,
  "message-circle": MessageCircle,
  calendar: Calendar,
  clock: Clock,
  "alarm-clock": AlarmClock,
  timer: Timer,
  list: List,
  check: Check,
  x: X,
  plus: Plus,
  "refresh-cw": RefreshCw,
  minus: Minus,
  wrench: Wrench,
  trash: Trash,
  users: Users,
  "volume-2": Volume2,
  user: User,
  baby: Baby,
  dog: Dog,
  cat: Cat,
  fish: Fish,
  bird: Bird,
} as const satisfies Record<string, ComponentType<LucideProps>>;

export type TagIconName = keyof typeof ICON_MAP;

/** Legacy curated names + the full central catalog (`iconCatalog.ts`). */
const FULL_MAP: Record<string, ComponentType<LucideProps>> = {
  ...(ICON_MAP as Record<string, ComponentType<LucideProps>>),
  ...Object.fromEntries(ICON_CATALOG.map((e) => [e.name, e.Icon])),
};

export const TAG_ICON_ALLOWLIST: ReadonlyArray<TagIconName> = Object.keys(FULL_MAP) as TagIconName[];

export function isKnownIconName(name: string | null | undefined): boolean {
  return !!name && name.trim().toLowerCase() in FULL_MAP;
}

export const SAFE_TAG_ICONS: ReadonlyArray<TagIconName> = TAG_ICON_ALLOWLIST;

export type LucideDynamicIconProps = LucideProps & {
  name: string | null | undefined;
  /** Rendered when name is null/invalid. */
  fallback?: React.ReactNode;
};

/**
 * Renders a Lucide icon by string name from the curated allowlist. Names
 * outside `SAFE_TAG_ICONS` render the `fallback` so a stale DB value never
 * crashes the page.
 */
export function LucideDynamicIcon({
  name,
  fallback = null,
  className,
  ...props
}: LucideDynamicIconProps) {
  const key = (name ?? "").trim().toLowerCase();
  const Icon = FULL_MAP[key];
  if (!Icon) return <>{fallback}</>;
  return <Icon className={cn(className)} {...props} />;
}

/**
 * Renders either a Lucide icon (when `name` is in the curated allowlist) or
 * a fallback glyph (emoji / single character). This is the canonical
 * resolver for "symbol" fields where legacy rows may still hold an emoji
 * while new rows store a Lucide icon name.
 */
export function TagOrSymbolIcon({
  name,
  fallbackGlyph,
  className,
  glyphClassName,
  ...props
}: LucideProps & {
  name: string | null | undefined;
  fallbackGlyph?: string | null;
  glyphClassName?: string;
}) {
  const key = (name ?? "").trim().toLowerCase();
  const isLucide = key in FULL_MAP;
  if (isLucide) {
    return <LucideDynamicIcon name={key} className={className} {...props} />;
  }
  const text = (fallbackGlyph ?? name ?? "").toString();
  return (
    <span aria-hidden className={cn("leading-none", glyphClassName)}>
      {text || "□"}
    </span>
  );
}
