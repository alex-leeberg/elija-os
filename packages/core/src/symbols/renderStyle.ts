/**
 * renderStyle — the single source of truth for symbol generation guardrails.
 *
 * A symbol set declares HOW it should look (`vector` = drawn AAC symbol,
 * `photo` = photograph). Each type carries a preset "hard constraints" line
 * appended to every generation prompt. A set may override the preset entirely
 * with its own text (`hardConstraints`), which is what makes photorealistic or
 * otherwise exotic themes possible without a code change.
 *
 * Pure module — imported by both the server generator and the client prompt
 * preview so the copied prompt and the generated prompt can never drift.
 */

export type SymbolRenderStyle = "vector" | "photo";

export const SYMBOL_RENDER_STYLES: SymbolRenderStyle[] = ["vector", "photo"];

/** Preset guardrails per render style. */
export const RENDER_STYLE_CONSTRAINTS: Record<SymbolRenderStyle, string> = {
  vector:
    "single AAC-style symbol, no text, no letters, no watermark, centered object, clean background, child-safe, low visual clutter, square composition suitable for 512x512 display.",
  photo:
    "photograph only, real people and real objects, natural lighting, no illustration, no vector art, no cartoon, no text, no letters, no watermark, one clear subject, child-safe, square composition suitable for 512x512 display.",
};

export function normalizeRenderStyle(value: unknown): SymbolRenderStyle {
  return value === "photo" ? "photo" : "vector";
}

/**
 * The constraints actually sent to the image model: the set's own override when
 * it has non-empty text, otherwise the preset for its render style.
 */
export function effectiveHardConstraints(
  designType: SymbolRenderStyle | null | undefined,
  hardConstraints: string | null | undefined,
): string {
  const override = hardConstraints?.trim();
  if (override) return override;
  return RENDER_STYLE_CONSTRAINTS[normalizeRenderStyle(designType)];
}

/** Full prompt assembly. Shared by the server generator and the UI preview. */
export function buildSymbolPrompt(input: {
  designPrompt: string | null | undefined;
  activityPrompt: string | null | undefined;
  designType?: SymbolRenderStyle | null;
  hardConstraints?: string | null;
  maxLength?: number;
}): string {
  const style = (input.designPrompt ?? "").trim();
  const activity = (input.activityPrompt ?? "").trim();
  const constraints = effectiveHardConstraints(input.designType, input.hardConstraints);
  // The style prompt is an OPTIONAL flavour layer: a set with none still gets a
  // fully valid prompt from its render-style guardrails alone. Omit the block
  // entirely so the result never starts with blank lines.
  const blocks = [style, `Activity concept: ${activity}`, `Hard constraints: ${constraints}`].filter(
    (block) => block.length > 0,
  );
  return blocks.join("\n\n").slice(0, input.maxLength ?? 3500);

}
