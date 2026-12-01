export const PUBLISHED_CONCEPT_COLUMNS = [] as const;
export const evaluateContentPublish = () => ({ ok: true, items: [] });
export const planClipSync = () => ({ toCopy: [], toSkip: [] });
export const planConceptSync = () => ({ toCopy: [], toSkip: [] });
export type SourceClip = Record<string, unknown>;
export type SourceConcept = Record<string, unknown>;
