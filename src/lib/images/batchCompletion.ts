export type CompletionRow = {
  setId: string;
  job: { id: string; status: string; done: number } | null;
};

/** Presentation-only: old completed jobs are a baseline, not new messages. */
export class BatchCompletionTracker {
  private seen = new Map<string, string>();
  private pending = new Set<string>();

  update(rows: readonly CompletionRow[]): string[] {
    for (const { setId, job } of rows) {
      if (!job) continue;
      const previous = this.seen.get(job.id);
      if ((previous === "running" || previous === "paused") && job.status === "done" && job.done > 0) {
        this.pending.add(setId);
      }
      this.seen.set(job.id, job.status);
    }
    if (rows.some(({ job }) => job?.status === "running")) return [];
    const completed = [...this.pending];
    this.pending.clear();
    return completed;
  }
}