/**
 * ParentAudioHistoryDrawer — the parent's own voice messages.
 *
 * Pinned favourites (with a title) sit on top and are never deleted; every
 * other recording shows how many days remain until automatic deletion.
 */
import { useCallback, useState } from "react";
import { Loader2, Star, Trash2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";

import { PARENT_AUDIO_TITLE_MAX } from "@elija-os/core/kid/parentTalk";
import { layerClass } from "@elija-os/core/ui/layers";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { SmartInput } from "@/components/ui/smart-input";
import { deleteParentAudioFn, getParentAudioUrlFn, setParentAudioFavoriteFn } from "@/lib/kid/parentTalk.functions";
import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { cn } from "@/lib/utils";
import { ClipPlayButton } from "@/components/live/ClipPlayButton";

export type ParentAudioItem = {
  id: string;
  createdAt: string;
  durationMs: number;
  favoriteTitle: string | null;
  daysLeft: number | null;
};

function Row({ item, onChanged }: { item: ParentAudioItem; onChanged: () => void }) {
  const { t, i18n } = useTranslation(["live"]);
  const fetchUrl = useServerFn(getParentAudioUrlFn);
  const setFav = useServerFn(setParentAudioFavoriteFn);
  const remove = useServerFn(deleteParentAudioFn);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const resolveUrl = useCallback(async () => {
    const accessToken = await getFreshAccessToken();
    if (!accessToken) return null;
    const res = await fetchUrl({ data: { accessToken, messageId: item.id } });
    return res.url ?? null;
  }, [fetchUrl, item.id]);

  const save = async (next: string | null) => {
    setBusy(true);
    setError(false);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("auth");
      await setFav({ data: { accessToken, messageId: item.id, title: next } });
      setEditing(false);
      setTitle("");
      onChanged();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const del = async () => {
    setLeaving(true);
    setError(false);
    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) throw new Error("auth");
      await remove({ data: { accessToken, messageId: item.id } });
      setGone(true);
      onChanged();
    } catch {
      setLeaving(false);
      setError(true);
    }
  };

  if (gone) return null;

  const when = new Intl.DateTimeFormat(i18n.language, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(new Date(item.createdAt));
  const seconds = Math.max(1, Math.round(item.durationMs / 1000));
  const fav = Boolean(item.favoriteTitle);

  return (
    <li className={cn("rounded-2xl border p-3", leaving && "talk-row-leaving pointer-events-none", fav ? "border-primary/50 bg-app-raised" : "border-border bg-app-control")}>
      <div className="flex items-center gap-3">
        <ClipPlayButton id={`msg:${item.id}`} resolveUrl={resolveUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-foreground">{item.favoriteTitle ?? t("live:parentTalk.parent.caption")}</p>
          <p className="text-sm text-muted-foreground">
            {when} · {seconds} s ·{" "}
            {item.daysLeft === null
              ? t("live:parentTalk.history.pinned")
              : item.daysLeft === 0
                ? t("live:parentTalk.history.deletesToday")
                : t("live:parentTalk.history.deletesIn", { count: item.daysLeft })}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => (fav ? void save(null) : setEditing((v) => !v))}
          aria-label={fav ? t("live:parentTalk.history.unpin") : t("live:parentTalk.history.pin")}
          aria-pressed={fav}
          className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground"
        >
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Star className={cn("h-5 w-5", fav && "text-foreground")} fill={fav ? "currentColor" : "none"} aria-hidden />}
        </button>
        <button
          type="button"
          disabled={leaving}
          onClick={() => void del()}
          aria-label={t("live:parentTalk.history.delete")}
          className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {editing ? (
        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) void save(title);
          }}
        >
          <div className="min-w-0 flex-1">
            <SmartInput
              autoFocus
              value={title}
              maxLength={PARENT_AUDIO_TITLE_MAX}
              onChange={setTitle}
              placeholder={t("live:parentTalk.history.titlePlaceholder")}
              label={t("live:parentTalk.history.titleLabel")}
              triggerClassName="border-border bg-app-chrome text-foreground hover:bg-app-raised hover:text-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={!title.trim() || busy}
            className="focus-ring min-h-11 rounded-full bubble-kid px-4 text-base font-semibold text-foreground disabled:opacity-50"
          >
            {t("live:parentTalk.history.save")}
          </button>
        </form>
      ) : null}
      {error ? <p className="mt-2 text-sm text-destructive">{t("live:parentTalk.error")}</p> : null}
    </li>
  );
}

export function ParentAudioHistoryDrawer({
  open,
  onOpenChange,
  history,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  history: { retentionDays: number; items: ParentAudioItem[] } | null;
  onChanged: () => void;
}) {
  const { t } = useTranslation(["live"]);
  const items = history?.items ?? [];
  const pinned = items.filter((i) => i.favoriteTitle);
  const rest = items.filter((i) => !i.favoriteTitle);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent surface="ink" overlayClassName={layerClass("talkHistory", "overlay")} className={`${layerClass("talkHistory", "content")} max-h-[88dvh] border-transparent md:mx-auto md:max-w-3xl`}>
        <DrawerHeader className="pb-4">
          <DrawerTitle className="text-lg font-semibold text-foreground">{t("live:parentTalk.history.title")}</DrawerTitle>
          <p className="text-sm text-muted-foreground">{t("live:parentTalk.history.retention", { count: history?.retentionDays ?? 30 })}</p>
        </DrawerHeader>
        <div className="space-y-4 overflow-y-auto px-4 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {!items.length ? <p className="text-base text-muted-foreground">{t("live:parentTalk.history.empty")}</p> : null}
          {pinned.length ? (
            <section>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("live:parentTalk.parent.favorites")}</h4>
              <ul className="space-y-2">{pinned.map((i) => <Row key={i.id} item={i} onChanged={onChanged} />)}</ul>
            </section>
          ) : null}
          {rest.length ? (
            <section>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("live:parentTalk.history.recent")}</h4>
              <ul className="space-y-2">{rest.map((i) => <Row key={i.id} item={i} onChanged={onChanged} />)}</ul>
            </section>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
