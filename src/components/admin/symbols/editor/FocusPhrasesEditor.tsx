/**
 * FocusPhrasesEditor — a second door into the real Kid View Focus Mode talker
 * of one activity. It renders the same `KidFocusPanel` in adult mode with the
 * same live source (`useFocusPhraseLinks`), detached from the plan and silent:
 * tiles never speak, so nothing reaches the parent chat. Presentation only.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, MessageCircle, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { useServerFn } from "@tanstack/react-start";

import { useFocusPhraseLinks } from "@/lib/talk/useFocusPhraseLinks";
import { resolveFocusPhrases } from "@elija-os/core/kid/focusMode";
import { KidFocusPanel } from "@/components/kid/KidFocusPanel";
import { getTalkSymbolMapFn } from "@/server/talkSymbols.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { TalkSymbolsDrawer } from "@/components/admin/talk/TalkSymbolsDrawer";
import { cn } from "@/lib/utils";

type Wish = { conceptKey: string; label: string; glyph?: string; imageUrl?: string | null };

export function FocusPhrasesEditor({
  familyId,
  conceptKey,
  wishes,
  label,
  imageUrl,
}: {
  familyId: string | null;
  conceptKey: string;
  wishes: readonly Wish[];
  label: string;
  imageUrl?: string | null;
}) {
  const { t, i18n } = useTranslation(["planner", "live"]);
  const [open, setOpen] = useState(false);
  const locale: "de" | "en" = i18n.language?.startsWith("en") ? "en" : "de";
  const links = useFocusPhraseLinks(familyId, conceptKey, t("live:focus.failed"));
  const sources = useMemo(() => ({ locale, wishes }), [locale, wishes]);
  const keys = useMemo(() => resolveFocusPhrases(conceptKey, links.rows), [conceptKey, links.rows]);
  const [pictures, setPictures] = useState<Record<string, { url: string }>>({});
  const fetchTalkSymbols = useServerFn(getTalkSymbolMapFn);
  const [editKey, setEditKey] = useState<string | null>(null);
  /* Same hysteresis as the Kid View phone Focus stage. */
  const [compact, setCompact] = useState(false);
  const onScroll = useCallback((e: React.UIEvent<HTMLElement>) => {
    const y = e.currentTarget.scrollTop;
    setCompact((c) => (c ? y > 4 : y > 40));
  }, []);
  useEffect(() => { if (!open) setCompact(false); }, [open]);

  /* The parent Vaul drawer's scroll lock cancels touchmove/wheel outside its
     tree. `window` capture runs before it; stop propagation only for gestures
     inside this overlay (never preventDefault) so native scroll + shrink work. */
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const isolate = (event: Event) => {
      const root = rootRef.current;
      if (root && event.target instanceof Node && root.contains(event.target)) {
        event.stopPropagation();
      }
    };
    const opts = { capture: true } as const;
    window.addEventListener("touchstart", isolate, opts);
    window.addEventListener("touchmove", isolate, opts);
    window.addEventListener("wheel", isolate, opts);
    return () => {
      window.removeEventListener("touchstart", isolate, opts);
      window.removeEventListener("touchmove", isolate, opts);
      window.removeEventListener("wheel", isolate, opts);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await getFreshAccessToken();
        if (!accessToken || cancelled) return;
        const result = (await fetchTalkSymbols({ data: { accessToken } })) as unknown as {
          pictures?: Record<string, { url: string }>;
        };
        if (!cancelled) setPictures(result?.pictures ?? {});
      } catch {
        /* pictograms stay */
      }
    })();
    return () => { cancelled = true; };
  }, [open, fetchTalkSymbols]);

  return (
    <>
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-elija-line bg-elija-panel px-3 text-elija-foreground py-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.99]"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/20 text-white">
            <MessageCircle className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate text-base font-semibold text-white">
            {t("planner:conceptEditor.focus.button")}
            <span className="font-normal text-white/90"> · {t("planner:conceptEditor.focus.countShort", { count: keys.length })}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-white" aria-hidden />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          ref={rootRef}
          className="fixed inset-0 z-[200] bg-elija-void text-elija-foreground outline-none"
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <Dialog.Title className="sr-only">{t("planner:conceptEditor.focus.open")}</Dialog.Title>
          {/* Pro frame + seal — identical to the Kid View adult mode. */}
          <div
            aria-hidden
            className="pointer-events-none fixed z-[210] border-4 border-elija-adult"
            style={{
              top: "max(2px, env(safe-area-inset-top))",
              right: "max(2px, env(safe-area-inset-right))",
              bottom: "max(2px, env(safe-area-inset-bottom))",
              left: "max(2px, env(safe-area-inset-left))",
              boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--elija-foreground) 22%, transparent)",
            }}
          />
          <Dialog.Close asChild>
            <button
              type="button"
              className="fixed z-[211] flex min-h-11 items-center gap-2 rounded-bl-2xl bg-elija-adult px-4 text-sm font-semibold uppercase tracking-[0.18em] text-elija-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-elija-foreground/60"
              style={{ top: "max(2px, env(safe-area-inset-top))", right: "max(2px, env(safe-area-inset-right))" }}
              aria-label={t("planner:conceptEditor.focus.close")}
            >
              {t("live:talk.pro.badge", { defaultValue: "Pro" })}
              <span aria-hidden className="h-4 w-px bg-elija-foreground/40" />
              <X className="h-4 w-4" strokeWidth={2.25} aria-hidden />
            </button>
          </Dialog.Close>
          <section
            className="h-dvh max-h-dvh overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] md:grid md:grid-cols-[3fr_2fr] md:overflow-hidden"
            onScroll={onScroll}
          >
            <div
              data-compact={compact || undefined}
              className="sticky top-0 z-30 flex flex-col items-center bg-elija-void p-4 pb-3 pt-[calc(env(safe-area-inset-top)+3.5rem)] transition-[padding] duration-300 data-[compact]:pt-[calc(env(safe-area-inset-top)+0.5rem)] md:static md:h-dvh md:justify-center md:p-10"
            >
              <div
                className={cn(
                  "flex w-full flex-col items-center transition-all duration-300 ease-out motion-reduce:transition-none",
                  compact ? "max-md:flex-row max-md:gap-3 max-md:pr-28" : "",
                )}
              >
                <div
                  className={cn(
                    "overflow-hidden rounded-[2rem] bg-white shadow-elija-soft transition-all duration-300 ease-out motion-reduce:transition-none",
                    compact ? "max-md:h-14 max-md:w-14 max-md:rounded-2xl" : "aspect-square w-full max-w-[min(100%,38dvh)] md:max-w-[460px]",
                  )}
                >
                  {imageUrl ? <img src={imageUrl} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <p
                  className={cn(
                    "mt-3 text-center text-2xl font-semibold text-elija-foreground transition-all duration-300",
                    compact && "max-md:mt-0 max-md:truncate max-md:text-left max-md:text-lg",
                  )}
                >
                  {label}
                </p>
              </div>
            </div>
            <div className="relative w-full px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] md:max-h-dvh md:overflow-y-auto md:py-10 md:pr-6">
              <KidFocusPanel
                keys={keys}
                sources={sources}
                pictures={pictures}
                adultMode
                onSpeak={() => undefined}
                onAdd={links.add}
                onRemove={links.remove}
                onReorder={links.reorder}
                onEdit={(tile) => setEditKey(tile.key)}
              />
            </div>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <TalkSymbolsDrawer open={Boolean(editKey)} editKey={editKey} onOpenChange={(o) => { if (!o) setEditKey(null); }} />
    </>
  );
}
