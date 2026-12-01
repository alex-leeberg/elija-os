import type { FeatureArticleSection } from "@/lib/cms.types";

export function splitFeatureSectionMedia(media: FeatureArticleSection["media"]) {
  const leadIndex = media.findIndex((entry) => entry.kind === "image");
  return {
    lead: leadIndex >= 0 ? media[leadIndex] : null,
    rest: leadIndex >= 0 ? media.filter((_, index) => index !== leadIndex) : [...media],
  };
}