import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { listAiCoreHistoryFn, protectAiTermsFn, publishAiCoreFn } from "@/server/aiCore.functions";
import { SmartInput } from "@/components/ui/smart-input";
import { BearBrandMark } from "@/components/branding/BearBrandMark";

type CoreVersion = {
  id: string;
  name: string;
  coreDirective: string;
  changeNote: string | null;
  createdAt: string;
  authorDisplayName: string | null;
};

type Props = {
  getAccessToken: () => Promise<string>;
  isAdmin: boolean;
};

const MIN_LEN = 40;
const MAX_LEN = 6000;

export function AiCoreSection({ getAccessToken, isAdmin }: Props) {
  const { t } = useTranslation(["settings", "common"]);
  const listHistory = useServerFn(listAiCoreHistoryFn);
  const publish = useServerFn(publishAiCoreFn);
  const protect = useServerFn(protectAiTermsFn);
  const [unprotected, setUnprotected] = useState<string[]>([]);
  const [protecting, setProtecting] = useState(false);

  const [versions, setVersions] = useState<CoreVersion[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [name, setName] = useState("ElijaOS AI");
  const [directive, setDirective] = useState("");
  const [changeNote, setChangeNote] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [historyOpen, setHistoryOpen] = useState(false);
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "saved" | "error">(
    "loading",
  );
  const [message, setMessage] = useState("");

  async function refresh() {
    try {
      const accessToken = await getAccessToken();
      const result = await listHistory({ data: { accessToken, limit: 30 } });
      const rows = result.versions as CoreVersion[];
      setVersions(rows);
      setActiveId(result.activeId);
      const active = rows.find((r) => r.id === result.activeId);
      if (active) {
        setName(active.name);
        setDirective(active.coreDirective);
      }
      setStatus("idle");
    } catch (err) {
      console.error("[ai-core-section] load failed", err);
      setStatus("error");
      setMessage(t("settings:ai.loadFailed"));
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = versions.find((v) => v.id === activeId) ?? null;
  const dirty =
    !!active &&
    (active.name !== name.trim() ||
      active.coreDirective !== directive.trim());
  const directiveLength = directive.trim().length;
  const canPublish =
    isAdmin &&
    dirty &&
    directiveLength >= MIN_LEN &&
    directiveLength <= MAX_LEN &&
    name.trim().length > 0 &&
    status !== "saving";

  async function handlePublish() {
    if (!canPublish) return;
    setStatus("saving");
    setMessage("");
    try {
      const accessToken = await getAccessToken();
      const res = await publish({
        data: {
          accessToken,
          name: name.trim(),
          coreDirective: directive.trim(),
          changeNote: changeNote.trim() || null,
        },
      });
      setChangeNote("");
      setUnprotected((res as { unprotected?: string[] }).unprotected ?? []);
      setMessage(t("settings:ai.published"));
      setStatus("saved");
      window.setTimeout(() => setStatus("idle"), 1200);
      await refresh();
    } catch (err) {
      console.error("[ai-core-section] publish failed", err);
      setMessage(
        err instanceof Error && err.message.includes("ai-core-directive-too-short")
          ? t("settings:ai.tooShort")
          : t("settings:ai.publishFailed"),
      );
      setStatus("error");
    }
  }

  async function handleProtect() {
    if (!unprotected.length) return;
    setProtecting(true);
    try {
      const accessToken = await getAccessToken();
      await protect({ data: { accessToken, terms: unprotected } });
      setUnprotected([]);
      setMessage(t("settings:ai.protect.done"));
    } catch (err) {
      console.error("[ai-core-section] protect failed", err);
      setMessage(t("settings:ai.protect.failed"));
    } finally {
      setProtecting(false);
    }
  }

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const card = "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
  const applies = t("settings:ai.applies", { returnObjects: true }) as string[];
  const statusLine =
    status === "loading"
      ? t("common:loading")
      : status === "saving"
        ? t("settings:ai.publishing")
        : status === "saved"
          ? message || t("common:saved")
          : status === "error"
            ? message || t("common:error")
            : active
              ? t("settings:ai.activeVersion", { date: new Date(active.createdAt).toLocaleString() })
              : t("settings:ai.noActiveVersion");

  return (
    <div className="space-y-4">
      <div className="px-1">
        <p className="text-lg leading-relaxed text-slate-700">{t("settings:ai.intro")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            {t("settings:ai.appliesTo")}
          </span>
          {Array.isArray(applies)
            ? applies.map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-900"
                >
                  {label}
                </span>
              ))
            : null}
        </div>
      </div>

      {unprotected.length > 0 && (
        <div role="status" className={card}>
          <p className="text-base text-slate-700">
            {t("settings:ai.protect.question", { words: unprotected.map((w) => `„${w}“`).join(", ") })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleProtect()}
              disabled={protecting}
              className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {protecting ? t("common:loading") : t("settings:ai.protect.yes")}
            </button>
            <button
              type="button"
              onClick={() => setUnprotected([])}
              className="min-h-11 rounded-full border border-slate-300 px-4 text-sm font-medium text-slate-700"
            >
              {t("settings:ai.protect.no")}
            </button>
          </div>
        </div>
      )}

      {/* Box 1 — bear name */}
      <section className={card}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          {t("settings:ai.nameTitle")}
        </h3>
        <div className="mt-4 flex items-center gap-4">
          <BearBrandMark size={56} shape="circle" className="ring-2 ring-white shadow-md outline outline-1 outline-slate-200" />
          <div className="min-w-0 flex-1">
            <SmartInput
              id="ai-core-name"
              value={name}
              onChange={(next) => setName(next.slice(0, 80))}
              disabled={!isAdmin}
              title={t("settings:ai.nameTitle")}
              className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-xl font-semibold text-slate-900"
              triggerClassName="w-full rounded-2xl bg-slate-50 px-4 text-xl font-semibold text-slate-900"
            />
          </div>
        </div>
        <p className="mt-3 text-base text-slate-700">{t("settings:ai.nameLead")}</p>
      </section>

      {/* Box 2 — core directive */}
      <section className={card}>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          {t("settings:ai.directive")}
        </h3>
        <p className="mt-2 text-base font-medium text-slate-800">{t("settings:ai.directiveWhy")}</p>
        <DirectiveLetter text={directive} empty={t("settings:ai.empty")} more={t("settings:ai.readMore")} less={t("settings:ai.readLess")} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <span aria-live="polite">{statusLine}</span>
          <span className={directiveLength > MAX_LEN ? "text-destructive" : undefined}>
            {directiveLength} / {MAX_LEN}
          </span>
        </div>
        {isAdmin ? (
          <div className="mt-4">
            <TextDrawerField
              value={directive}
              onChange={(next) => setDirective(next)}
              maxLength={MAX_LEN}
              label={t("settings:ai.edit")}
              title={t("settings:ai.directive")}
              placeholder={t("settings:ai.directivePlaceholder")}
              triggerClassName="min-h-12 rounded-2xl bg-slate-50 text-base [&_*]:line-clamp-1"
            />
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-600">{t("settings:ai.readOnly")}</p>
        )}
      </section>

      {isAdmin && dirty ? (
        <section className={card}>
          <label className="text-sm font-semibold text-slate-700" htmlFor="ai-core-change-note">
            {t("settings:ai.changeNote")} <span className="text-slate-500">{t("settings:ai.optional")}</span>
          </label>
          <SmartInput
            id="ai-core-change-note"
            value={changeNote}
            onChange={(next) => setChangeNote(next.slice(0, 500))}
            placeholder={t("settings:ai.changeNotePlaceholder")}
            title={t("settings:ai.changeNote")}
            className="mt-2 h-11 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-900"
            triggerClassName="mt-2 w-full rounded-2xl bg-slate-50 px-4 text-base"
          />
          <button
            type="button"
            onClick={handlePublish}
            disabled={!canPublish}
            className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 sm:w-auto"
          >
            {t("settings:ai.publish")}
          </button>
        </section>
      ) : null}

      <section className={card}>
        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          className="min-h-11 text-base font-semibold text-slate-900 hover:underline"
        >
          {historyOpen
            ? t("settings:ai.hideHistory", { count: versions.length })
            : t("settings:ai.showHistory", { count: versions.length })}
        </button>
        {historyOpen ? (
          <ol className="mt-3 space-y-3">
            {versions.map((v) => {
              const isActive = v.id === activeId;
              const isOpen = !!expanded[v.id];
              return (
                <li
                  key={v.id}
                  className={`rounded-2xl border p-4 ${isActive ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-slate-50"}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-base font-semibold text-slate-900">
                      {v.name}
                      {isActive ? (
                        <span className="ml-2 rounded-full bg-amber-200 px-2 py-0.5 text-xs font-bold uppercase text-amber-900">
                          {t("settings:ai.active")}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-slate-600">
                      {new Date(v.createdAt).toLocaleString()}
                      {v.authorDisplayName ? ` · ${v.authorDisplayName}` : ""}
                    </p>
                  </div>
                  {v.changeNote ? <p className="mt-1 text-sm italic text-slate-600">“{v.changeNote}”</p> : null}
                  <button
                    type="button"
                    onClick={() => toggleExpand(v.id)}
                    className="mt-2 min-h-11 text-sm font-semibold text-primary hover:underline"
                  >
                    {isOpen ? t("settings:ai.hideDirective") : t("settings:ai.viewDirective")}
                  </button>
                  {isOpen ? (
                    <p className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-base leading-relaxed text-slate-800">
                      {v.coreDirective}
                    </p>
                  ) : null}
                </li>
              );
            })}
            {versions.length === 0 ? <li className="text-sm text-slate-600">{t("settings:ai.noVersions")}</li> : null}
          </ol>
        ) : null}
      </section>
    </div>
  );
}

/** The active directive as a calm, readable "letter" — no monospace. */
function DirectiveLetter({ text, empty, more, less }: { text: string; empty: string; more: string; less: string }) {
  const [open, setOpen] = useState(false);
  const long = text.trim().length > 420;
  return (
    <div className="mt-4 rounded-2xl border border-amber-100 border-l-4 border-l-amber-300 bg-amber-50/60 p-4 sm:p-5">
      <div className={`relative ${long && !open ? "max-h-[13.5rem] overflow-hidden" : ""}`}>
        <p className="whitespace-pre-wrap text-lg leading-relaxed text-slate-800">{text.trim() || empty}</p>
        {long && !open ? (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-amber-50 to-transparent" />
        ) : null}
      </div>
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-2 min-h-11 text-base font-semibold text-amber-900 hover:underline"
        >
          {open ? less : more}
        </button>
      ) : null}
    </div>
  );
}
