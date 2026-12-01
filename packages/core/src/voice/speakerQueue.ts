/** One queue per browser runtime. No activity cooldown: every card is valid; only WAITING duplicates collapse (R1–R3). */
import { admitJob, isDroppable, isRepeatOfPlaying, PANIC_WINDOW_MS } from "./speakerRules";
export type SpeakerKind = "parent_audio" | "bear" | "talker";
export type SpeakerOutcome = "played" | "muted" | "skipped" | "failed" | "interrupted" | "blocked";
/** Step 3 groundwork: who speaks and which devices should hear it. Default = this device only. */
export type SpeakerSender = "plan" | "child" | "parent" | "preview";
export type SpeakerTarget = { kind: "this_device" } | { kind: "devices"; deviceIds: string[] };
export function targetsDevice(target: SpeakerTarget | undefined, deviceId: string): boolean {
  if (!target || target.kind === "this_device") return true;
  return target.deviceIds.includes(deviceId);
}
export type SpeakerJob = {
  owner: object;
  sender?: SpeakerSender;
  target?: SpeakerTarget;
  kind: SpeakerKind;
  interrupt?: boolean;
  /** R1: identical waiting sentences collapse into one. */
  dedupeKey?: string | null;
  /** Plan done/now lines and parent audio are never dropped by R2/R3. */
  protected?: boolean;
  allowed: () => "allowed" | "muted" | "skipped";
  play: (signal: AbortSignal) => Promise<SpeakerOutcome>;
  report?: (outcome: SpeakerOutcome | "queued", reason?: string) => void;
};
const priority: Record<SpeakerKind, number> = { parent_audio: 0, bear: 1, talker: 2 };

export function createSpeakerQueue() {
  type Entry = { job: SpeakerJob; resolve: (result: SpeakerOutcome) => void };
  const pending: Entry[] = [];
  const tapTimes: number[] = [];
  let active: { entry: Entry; controller: AbortController } | null = null;
  let pumping = false;
  const settle = (entry: Entry, result: SpeakerOutcome, reason?: string) => {
    entry.job.report?.(result, reason);
    entry.resolve(result);
  };
  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (pending.length) {
        pending.sort((a, b) => Number(Boolean(b.job.interrupt)) - Number(Boolean(a.job.interrupt)) || priority[a.job.kind] - priority[b.job.kind]);
        const entry = pending.shift();
        if (!entry) break;
        const allowed = entry.job.allowed();
        if (allowed !== "allowed") { settle(entry, allowed, "not allowed at playback time"); continue; }
        const controller = new AbortController();
        active = { entry, controller };
        let result: SpeakerOutcome;
        try { result = await entry.job.play(controller.signal); }
        catch { result = "failed"; }
        if (controller.signal.aborted) result = "interrupted";
        settle(entry, result, controller.signal.aborted ? String(controller.signal.reason) : undefined);
        active = null;
      }
    } finally { pumping = false; }
  }
  return {
    busy: () => pumping || pending.length > 0,
    enqueue(job: SpeakerJob): Promise<SpeakerOutcome> {
      const allowed = job.allowed();
      if (allowed !== "allowed") {
        job.report?.(allowed, "not allowed at enqueue time");
        return Promise.resolve(allowed);
      }
      if (isRepeatOfPlaying(job, active?.entry.job.dedupeKey)) {
        job.report?.("skipped", "R0 repeat tap: same sentence is playing right now");
        return Promise.resolve("skipped");
      }
      const now = Date.now();
      if (isDroppable(job)) { tapTimes.push(now); while (tapTimes.length && now - tapTimes[0] > PANIC_WINDOW_MS) tapTimes.shift(); }
      const decision = admitJob(job, pending.map((e) => e.job), tapTimes, now);
      if (decision.action === "coalesce") {
        job.report?.("skipped", "R1 coalesced: same sentence already waiting");
        return Promise.resolve("skipped");
      }
      for (const i of [...decision.drop].sort((a, b) => b - a)) {
        const [dropped] = pending.splice(i, 1);
        if (dropped) settle(dropped, "skipped", decision.code === "panic_trimmed" ? "R3 panic_trimmed: many taps, only the latest is spoken" : "R2 queue_full: oldest child tap dropped");
      }
      if (job.interrupt) active?.controller.abort("child tap");
      job.report?.("queued", decision.code === "panic_trimmed" ? "R3 panic detected" : undefined);
      return new Promise((resolve) => { pending.push({ job, resolve }); void pump(); });
    },
    /** Drops WAITING jobs with this dedupe key (never protected lines, never the one playing). */
    cancelWaitingKey(dedupeKey: string, reason: string) {
      for (let i = pending.length - 1; i >= 0; i--) {
        const entry = pending[i];
        if (!entry || entry.job.protected || entry.job.dedupeKey !== dedupeKey) continue;
        pending.splice(i, 1);
        settle(entry, "skipped", reason);
      }
    },
    cancelOwner(owner: object, reason = "view closed or sound off") {
      for (let i = pending.length - 1; i >= 0; i--) {
        const entry = pending[i];
        if (entry?.job.owner !== owner) continue;
        pending.splice(i, 1);
        settle(entry, "skipped", reason);
      }
      if (active?.entry.job.owner === owner) active.controller.abort(reason);
    },
  };
}