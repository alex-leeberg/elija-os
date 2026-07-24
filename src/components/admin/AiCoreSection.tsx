import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { TextDrawerField } from "@/components/ui/text-drawer-field";
import { listAiCoreHistoryFn, publishAiCoreFn } from "@/server/aiCore.functions";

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
      await publish({
        data: {
          accessToken,
          name: name.trim(),
          coreDirective: directive.trim(),
          changeNote: changeNote.trim() || null,
        },
      });
      setChangeNote("");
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

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="rounded-3xl border border-border bg-card p-6 text-card-foreground">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-xl font-semibold tracking-normal">
            {t("settings:ai.title")}
          </h3>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("settings:ai.description")}
          </p>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {status === "loading"
            ? t("common:loading")
            : status === "saving"
              ? t("settings:ai.publishing")
              : status === "saved"
                ? message || t("common:saved")
                : status === "error"
                  ? message || t("common:error")
                  : active
                    ? t("settings:ai.activeVersion", { date: new Date(active.createdAt).toLocaleString() })
                    : t("settings:ai.noActiveVersion")}
        </p>
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <label
            className="text-sm font-semibold text-muted-foreground"
            htmlFor="ai-core-name"
          >
            {t("settings:ai.name")}
          </label>
          <input
            id="ai-core-name"
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, 80))}
            disabled={!isAdmin}
            className="mt-2 h-12 w-full rounded-2xl border border-border bg-background px-4 text-base font-semibold text-foreground outline-none focus:border-primary disabled:opacity-60"
          />
        </div>

        <div>
          <div className="flex items-end justify-between">
            <label
              className="text-sm font-semibold text-muted-foreground"
              htmlFor="ai-core-directive"
            >
              {t("settings:ai.directive")}
            </label>
            <span
              className={`text-xs ${
                directiveLength > MAX_LEN
                  ? "text-destructive"
                  : "text-muted-foreground"
              }`}
            >
              {directiveLength} / {MAX_LEN}
            </span>
          </div>
          <TextDrawerField
            value={directive}
            onChange={(next) => setDirective(next)}
            disabled={!isAdmin}
            maxLength={MAX_LEN}
            label={t("settings:ai.directive")}
            title={t("settings:ai.directive")}
            placeholder={t("settings:ai.directivePlaceholder")}
            triggerClassName="mt-2 min-h-[64px] rounded-2xl bg-background font-mono text-sm leading-6"
          />
        </div>

        <div>
          <label
            className="text-sm font-semibold text-muted-foreground"
            htmlFor="ai-core-change-note"
          >
            {t("settings:ai.changeNote")} <span className="opacity-60">{t("settings:ai.optional")}</span>
          </label>
          <input
            id="ai-core-change-note"
            value={changeNote}
            onChange={(event) => setChangeNote(event.target.value.slice(0, 500))}
            disabled={!isAdmin}
            placeholder={t("settings:ai.changeNotePlaceholder")}
            className="mt-2 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handlePublish}
            disabled={!canPublish}
            className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {t("settings:ai.publish")}
          </button>
          {!dirty && active ? (
            <span className="text-xs text-muted-foreground">
              {t("settings:ai.noChanges")}
            </span>
          ) : null}
          {!isAdmin ? (
            <span className="text-xs text-muted-foreground">
              {t("settings:ai.readOnly")}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-6 border-t border-border pt-5">
        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          className="text-sm font-semibold text-foreground hover:underline"
        >
          {historyOpen
            ? t("settings:ai.hideHistory", { count: versions.length })
            : t("settings:ai.showHistory", { count: versions.length })}
        </button>
        {historyOpen ? (
          <ol className="mt-4 space-y-3">
            {versions.map((v) => {
              const isActive = v.id === activeId;
              const isOpen = !!expanded[v.id];
              return (
                <li
                  key={v.id}
                  className={`rounded-2xl border p-4 ${
                    isActive
                      ? "border-primary bg-primary/5"
                      : "border-border bg-background"
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">
                      {v.name}
                      {isActive ? (
                        <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">
                          {t("settings:ai.active")}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(v.createdAt).toLocaleString()}
                      {v.authorDisplayName ? ` · ${v.authorDisplayName}` : ""}
                    </p>
                  </div>
                  {v.changeNote ? (
                    <p className="mt-1 text-xs italic text-muted-foreground">
                      “{v.changeNote}”
                    </p>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => toggleExpand(v.id)}
                    className="mt-2 text-xs font-semibold text-primary hover:underline"
                  >
                    {isOpen ? t("settings:ai.hideDirective") : t("settings:ai.viewDirective")}
                  </button>
                  {isOpen ? (
                    <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-muted p-3 font-mono text-xs leading-5 text-foreground">
                      {v.coreDirective}
                    </pre>
                  ) : null}
                </li>
              );
            })}
            {versions.length === 0 ? (
              <li className="text-sm text-muted-foreground">{t("settings:ai.noVersions")}</li>
            ) : null}
          </ol>
        ) : null}
      </div>
    </div>
  );
}
