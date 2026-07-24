/**
 * Thin wrapper around the shared <TimeRangePresetBar>. Kept as a separate
 * export so existing imports in SomatogramChart.tsx keep working while the
 * underlying implementation lives in one place.
 */
import {
  TimeRangePresetBar,
  type TimeRangePresetKey,
} from "@/components/admin/timeline/TimeRangePresetBar";

export function SomatogramPresetBar({
  active,
  onSelect,
}: {
  active: TimeRangePresetKey | null;
  onSelect: (key: TimeRangePresetKey) => void;
}) {
  return <TimeRangePresetBar active={active} onSelect={onSelect} />;
}
