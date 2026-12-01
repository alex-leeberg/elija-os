/** AAC first-person composition without changing a theme's visual identity. */
import { buildSymbolPrompt, type SymbolRenderStyle } from "../symbols/renderStyle";

export function buildTalkImagePrompt(input: {
  designPrompt?: string | null;
  description: string;
  designType?: SymbolRenderStyle | null;
  hardConstraints?: string | null;
}): string {
  // Existing bear styles contain an explicit guardian block. Remove only that
  // block; keep clothing, proportions and visual style from the active theme.
  const style = (input.designPrompt ?? "").replace(
    /(?:^|\n)[^\n]*GUARDIAN[^\n]*\n[\s\S]*?(?=\n[A-Z][A-Z _-]{2,}:|$)/gi,
    "",
  ).split("\n").filter((line) => !/guardian|passive.{0,20}observer|dad.{0,35}(?:watch|observ)|mom.{0,35}(?:watch|observ)/i.test(line)).join("\n");
  const base = buildSymbolPrompt({
    designPrompt: style,
    activityPrompt: input.description,
    designType: input.designType ?? null,
    hardConstraints: input.hardConstraints ?? null,
    maxLength: 2800,
  });
  return `${base}\n\nAAC COMMUNICATION CONTEXT (takes precedence over observer rules): First-person communication, one clear subject, instantly recognizable on a small tile. If this theme depicts bears, use only its young bear, with the theme's exact appearance and clothing. No guardian bear or passive adult observer. A caregiver may appear ONLY when the sentence explicitly requests an adult or active help. Express the actual feeling or gesture; do not force a smile. For an object request, emphasize the requested object. No text, no letters, no background clutter.`;
}