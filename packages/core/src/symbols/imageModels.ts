/**
 * In-app image models for activity/talker symbol generation.
 *
 * One catalog decides which models a family may pick, what each costs in fish
 * and which "card tier" its button wears. Add a model by appending an entry —
 * UI, server gate and charge all read from here, so price and charge cannot
 * drift. Prices keep the Sunburst relation (real cost × ≥2, rounded up).
 */
export type ImageModelTier = "standard" | "silver" | "gold" | "black";
export type ImageModelProvider = "openai" | "google";

export type ImageModelOption = {
  key: string;
  /** Exact Lovable AI Gateway model id. */
  gatewayModel: string;
  provider: ImageModelProvider;
  /** Gateway request contract on /v1/images/generations. */
  requestFormat: "openai" | "gemini-chat" | "generate-content";
  /** Display title (no dashes). */
  title: string;
  priceFish: number;
  tier: ImageModelTier;
};

export const IMAGE_MODELS: readonly ImageModelOption[] = [
  { key: "gpt-image-2.5-sunburst", gatewayModel: "openai/gpt-image-2.5-sunburst", provider: "openai", requestFormat: "openai", title: "GPT Image 2.5 Sunburst", priceFish: 1, tier: "standard" },
  { key: "gemini-3.1-flash-lite-image", gatewayModel: "google/gemini-3.1-flash-lite-image", provider: "google", requestFormat: "generate-content", title: "Gemini 3.1 Flash Lite Image", priceFish: 3, tier: "gold" },
  { key: "gemini-3-pro-image", gatewayModel: "google/gemini-3-pro-image", provider: "google", requestFormat: "gemini-chat", title: "Gemini 3 Pro Image", priceFish: 12, tier: "black" },
] as const;

export const DEFAULT_IMAGE_MODEL_KEY = "gpt-image-2.5-sunburst";

/** Unknown / missing keys fall back to the cheapest default — never to a pricier model. */
export function resolveImageModel(key: string | null | undefined): ImageModelOption {
  return IMAGE_MODELS.find((m) => m.key === key) ?? IMAGE_MODELS.find((m) => m.key === DEFAULT_IMAGE_MODEL_KEY)!;
}
