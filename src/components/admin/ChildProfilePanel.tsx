import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { BiologicalSexPickerDrawer } from "@/components/admin/BiologicalSexPickerDrawer";
import { TextDrawerField } from "@/components/ui/text-drawer-field";
import {
  getChildProfileFn,
  upsertChildProfileFn,
} from "@/server/childProfile.functions";


type Form = {
  displayName: string;
  pronouns: string;
  biologicalSex: "" | "male" | "female";
  dateOfBirth: string;
  diagnosis: string;
  sensoryProfile: string;
  communicationStyle: string;
  interests: string;
  triggers: string;
  calmingStrategies: string;
  rulesOfEngagement: string;
  freeformNotes: string;
};

const EMPTY: Form = {
  displayName: "Elija",
  pronouns: "",
  biologicalSex: "",
  dateOfBirth: "",
  diagnosis: "",
  sensoryProfile: "",
  communicationStyle: "",
  interests: "",
  triggers: "",
  calmingStrategies: "",
  rulesOfEngagement: "",
  freeformNotes: "",
};

export function ChildProfilePanel({
  getAccessToken,
  registerCopy,
}: {
  getAccessToken: () => Promise<string>;
  registerCopy?: (fn: () => void) => void;
}) {
  const { t } = useTranslation(["settings"]);
  const loadFn = useServerFn(getChildProfileFn);
  const saveFn = useServerFn(upsertChildProfileFn);
  const [form, setForm] = useState<Form>(EMPTY);
  const formRef = useRef<Form>(EMPTY);
  formRef.current = form;
  const [status, setStatus] = useState<"loading" | "idle" | "saving" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const token = await getAccessToken();
        const data = await loadFn({ data: { accessToken: token } });
        if (!alive) return;
        if (data) {
          setForm({
            displayName: data.displayName,
            pronouns: data.pronouns ?? "",
            biologicalSex: (data.biologicalSex === "male" || data.biologicalSex === "female")
              ? data.biologicalSex
              : "",
            dateOfBirth: data.dateOfBirth ?? "",
            diagnosis: data.diagnosis ?? "",
            sensoryProfile: data.sensoryProfile ?? "",
            communicationStyle: data.communicationStyle ?? "",
            interests: data.interests ?? "",
            triggers: data.triggers ?? "",
            calmingStrategies: data.calmingStrategies ?? "",
            rulesOfEngagement: data.rulesOfEngagement ?? "",
            freeformNotes: data.freeformNotes ?? "",
          });
        }
        setStatus("idle");
      } catch {
        if (alive) setStatus("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadFn, getAccessToken]);

  useEffect(() => {
    if (!registerCopy) return;
    const labels: Array<[keyof Form, string]> = [
      ["displayName", t("settings:child.displayName")],
      ["pronouns", t("settings:child.pronouns")],
      ["biologicalSex", t("settings:child.biologicalSex")],
      ["dateOfBirth", t("settings:child.dateOfBirth")],
      ["diagnosis", t("settings:child.diagnosis")],
      ["sensoryProfile", t("settings:child.sensory")],
      ["communicationStyle", t("settings:child.communication")],
      ["interests", t("settings:child.interests")],
      ["triggers", t("settings:child.triggers")],
      ["calmingStrategies", t("settings:child.calming")],
      ["rulesOfEngagement", t("settings:child.rules")],
      ["freeformNotes", t("settings:child.notes")],
    ];
    registerCopy(() => {
      const current = formRef.current;
      const text = labels
        .map(([k, label]) => {
          const v = (current[k] ?? "").toString().trim();
          return v ? `${label}: ${v}` : null;
        })
        .filter((line): line is string => line !== null)
        .join("\n\n");
      void (async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast.success(t("settings:child.copied"));
        } catch {
          toast.error(t("settings:child.copyFailed"));
        }
      })();
    });
  }, [registerCopy, t]);

  async function save() {
    setStatus("saving");
    setMessage("");
    try {
      const token = await getAccessToken();
      await saveFn({
        data: {
          accessToken: token,
          displayName: form.displayName.trim() || "Elija",
          pronouns: form.pronouns.trim() || null,
          biologicalSex: form.biologicalSex === "" ? null : form.biologicalSex,
          dateOfBirth: form.dateOfBirth || null,
          diagnosis: form.diagnosis.trim() || null,
          sensoryProfile: form.sensoryProfile.trim() || null,
          communicationStyle: form.communicationStyle.trim() || null,
          interests: form.interests.trim() || null,
          triggers: form.triggers.trim() || null,
          calmingStrategies: form.calmingStrategies.trim() || null,
          rulesOfEngagement: form.rulesOfEngagement.trim() || null,
          freeformNotes: form.freeformNotes.trim() || null,
        },
      });
      setMessage(t("settings:child.saved"));
      setStatus("idle");
    } catch {
      setMessage(t("settings:child.saveFailed"));
      setStatus("error");
    }
  }

  function field<K extends keyof Form>(key: K, label: string, _rows: number, placeholder = "") {
    return (
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
        {label}
        <TextDrawerField
          value={form[key]}
          onChange={(next) => setForm((f) => ({ ...f, [key]: next.slice(0, 4000) }))}
          title={label}
          placeholder={placeholder}
          maxLength={4000}
          triggerClassName="min-h-[5rem] items-start"
        />
      </label>
    );
  }

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-sm text-muted-foreground">{t("settings:child.intro")}</p>

      <div className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          {t("settings:child.displayName")}
          <input
            value={form.displayName}
            onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value.slice(0, 80) }))}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          {t("settings:child.pronouns")}
          <input
            value={form.pronouns}
            onChange={(e) => setForm((f) => ({ ...f, pronouns: e.target.value.slice(0, 40) }))}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          {t("settings:child.dateOfBirth")}
          <input
            type="date"
            value={form.dateOfBirth}
            onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-primary"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
          {t("settings:child.biologicalSex")}
          <BiologicalSexPickerDrawer
            value={form.biologicalSex}
            onChange={(next) => setForm((f) => ({ ...f, biologicalSex: next }))}
            title={t("settings:child.biologicalSex")}
          />
          <span className="text-[10px] font-normal text-muted-foreground">
            {t("settings:child.biologicalSexHelp")}
          </span>
        </label>

        {field("diagnosis", t("settings:child.diagnosis"), 2, t("settings:child.diagnosisPlaceholder"))}
        {field("sensoryProfile", t("settings:child.sensory"), 2, t("settings:child.sensoryPlaceholder"))}
        {field("communicationStyle", t("settings:child.communication"), 2, t("settings:child.communicationPlaceholder"))}
        {field("interests", t("settings:child.interests"), 2, t("settings:child.interestsPlaceholder"))}
        {field("triggers", t("settings:child.triggers"), 2, t("settings:child.triggersPlaceholder"))}
        {field("calmingStrategies", t("settings:child.calming"), 2, t("settings:child.calmingPlaceholder"))}
        {field("rulesOfEngagement", t("settings:child.rules"), 2, t("settings:child.rulesPlaceholder"))}
        <div className="sm:col-span-2">
          {field("freeformNotes", t("settings:child.notes"), 4, t("settings:child.notesPlaceholder"))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={status === "saving" || status === "loading"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {t("settings:child.save")}
        </button>
        <p className={`text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {message}
        </p>
      </div>
    </div>
  );
}
