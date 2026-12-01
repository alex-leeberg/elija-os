export const ACTIVITY_EDITOR_TONE = {
  identity: "blue",
  picture: "green",
  place: "sky",
  energy: "amber",
  duration: "brown",
  behavior: "violet",
  autolog: "teal",
  microsteps: "cyan",
  childChoice: "rose",
  memo: "slate",
  stepName: "blue",
  stepTimer: "brown",
  stepPicture: "green",
} as const;

export type ActivityEditorTone = (typeof ACTIVITY_EDITOR_TONE)[keyof typeof ACTIVITY_EDITOR_TONE];