import { Activity, Moon, Smile } from "lucide-react";

import { MetricRatingCard, type MetricRatingCardProps } from "./MetricRatingCard";

type Props = Omit<MetricRatingCardProps, "title" | "icon">;

export function MetricCardSleep(props: Props) {
  return (
    <MetricRatingCard
      title="Sleep"
      icon={<Moon className="h-4 w-4" aria-hidden />}
      {...props}
    />
  );
}

export function MetricCardMood(props: Props) {
  return (
    <MetricRatingCard
      title="Mood"
      icon={<Smile className="h-4 w-4" aria-hidden />}
      {...props}
    />
  );
}

export function MetricCardBowel(props: Props) {
  return (
    <MetricRatingCard
      title="Bowel"
      icon={<Activity className="h-4 w-4" aria-hidden />}
      {...props}
    />
  );
}
