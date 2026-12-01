import { stripLeadingBearIdentity } from "@/lib/branding/normalizeBearIdentity";
import { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import type { UnifiedMessageRow } from "@/server/unifiedChat.server";

/**
 * Compact, non-intrusive pill for SRE / watchdog alerts inside the
 * Bear chat. Replaces the giant AI bubble that used to leak
 * SRE noise into the conversation.
 *
 * - Always rendered, but visually very low-weight
 * - Tap to expand the full body (debugging only)
 * - "Copy prompt" button extracts the "Lovable prompt:" segment
 * - Hidden once the alert is closed (handled upstream)
 */
function extractLovablePrompt(body: string): string {
  const marker = /lovable prompt\s*:/i;
  const m = body.match(marker);
  if (!m || m.index === undefined) return body;
  const after = body.slice(m.index + m[0].length);
  // Take through the next blank line, or to end of string.
  const blank = after.search(/\n\s*\n/);
  return (blank >= 0 ? after.slice(0, blank) : after).trim();
}

export function SreAlertPill({ message }: { message: UnifiedMessageRow }) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation("live");
  const meta = (message.metadata ?? {}) as {
    goal_slug?: string;
    severity?: string;
    audience_user_id?: string | null;
  };
  const slug = meta.goal_slug ?? "watchdog";
  const severity = meta.severity ?? "info";

  const handleCopy = async () => {
    const prompt = extractLovablePrompt(message.body);
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success(t("sreAlert.copied", "Prompt copied"));
    } catch (err) {
      console.error("[SreAlertPill] copy failed", err);
      toast.error(t("sreAlert.copyFailed", "Could not copy"));
    }
  };

  return (
    <div className="mx-auto w-full max-w-md self-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
"flex w-full items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-sm font-medium text-amber-700 hover:bg-amber-500/20",
          severity === "critical" && "border-destructive/50 bg-destructive/10 text-destructive",
        )}
        aria-expanded={open}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="font-semibold">
          {t("sreAlert.label", "Watchdog")}
        </span>
        <span className="truncate">{slug}</span>
        <span className="ml-auto opacity-60">
          {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </span>
      </button>
      {open ? (
        <div className="mt-1 rounded-lg border border-border/60 glass-slate">
          <div className="flex items-center justify-end border-b border-border/40 px-2 py-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden />
              {t("sreAlert.copyPrompt", "Copy prompt")}
            </button>
          </div>
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap px-3 py-2 text-sm leading-relaxed text-muted-foreground">
            {stripLeadingBearIdentity(message.body)}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
