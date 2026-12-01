export type TimelineSection = "future" | "present" | "past";

export function timelineSection(dayDate: string, today: string): TimelineSection {
  if (dayDate > today) return "future";
  if (dayDate === today) return "present";
  return "past";
}

export function sectionStarts<T extends { dayDate: string }>(days: readonly T[], today: string) {
  const seen = new Set<TimelineSection>();
  return days.map((day) => {
    const section = timelineSection(day.dayDate, today);
    const startsSection = !seen.has(section);
    seen.add(section);
    return { day, section, startsSection };
  });
}