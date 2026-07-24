/**
 * Wave 3 shim — the real implementation lives in `@elija-os/core/ui/skeleton`.
 * Kept at this path so existing imports (`@/components/ui/skeleton`) remain
 * stable across the tenant/kernel split. See the kernel file for the full
 * "Skeleton Laws" documentation.
 */
export {
  Skeleton,
  SkeletonText,
  SkeletonAvatar,
  SkeletonChip,
  SkeletonTile,
  SkeletonCard,
  SkeletonRow,
} from "@elija-os/core/ui/skeleton";
