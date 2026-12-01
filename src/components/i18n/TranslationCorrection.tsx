/**
 * Parent view/correction of the English version of one FAMILY text.
 * Shared (standard) activities are translated by the system in the
 * background, so the box stays hidden for them; family texts only show it
 * when the family actually uses English. A correction is stored as `manual`
 * and never overwritten automatically. With the family's AI asleep the
 * auto button turns into a sleeping-bear button that opens the pause drawer.
 * Display-only layer — the German source row is never touched.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Languages, Moon, RefreshCw } from "lucide-react";

import { AsyncButton } from "@/components/ui/async-button";
import { Button } from "@/components/ui/button";
import { SmartInput } from "@/components/ui/smart-input";
import { EditorCard } from "@/components/admin/symbols/editor/EditorCard";
import { MasterPauseDrawer } from "@/components/admin/settings/MasterPauseDrawer";
import {
  buildTranslationIndex,
  localizeText,
  type TranslatableEntity,
  type TranslationRow,
} from "@elija-os/core/i18n/localizedContent";
import {
  listContentTranslationsFn,
  saveManualTranslationFn,
  translateContentFn,
  translationContextFn,
} from "@/lib/i18n/contentTranslations.functions";

export function TranslationCorrection({
  familyId,
  entityType,
  entityId,
  source,
  className,
}: {
  familyId: string | null;
  entityType: TranslatableEntity;
  entityId: string | null | undefined;
  source: string;
  className?: string;
}) {
  const { t } = useTranslation(["planner"]);
  const qc = useQueryClient();
  const [pauseOpen, setPauseOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["content-translations", "en"],
    staleTime: 5 * 60_000,
    queryFn: async () => (await listContentTranslationsFn({ data: { locale: "en" } })).rows as TranslationRow[],
  });
  const ctx = useQuery({
    queryKey: ["translation-context", familyId, entityType, entityId],
    enabled: !!familyId && !!entityId,
    staleTime: 60_000,
    queryFn: async () =>
      translationContextFn({
        data: { familyId: familyId as string, conceptKey: entityType === "activity_concept" ? (entityId as string) : `-${entityType}` },
      }),
  });
  const index = useMemo(() => (data?.length ? buildTranslationIndex(data) : null), [data]);
  const current = localizeText({ index, entityType, entityId, field: "label", source, locale: "en" });
  const has = current !== source;
  const [value, setValue] = useState(has ? current : "");
  useEffect(() => setValue(has ? current : ""), [current, has]);
  if (!familyId || !entityId || !source.trim() || !ctx.data) return null;
  // Shared activities: system translates in the background. Single-language
  // families: nothing to correct, the box would only confuse.
  if (ctx.data.canon || !ctx.data.languageUsed) return null;
  const asleep = ctx.data.aiPaused;
  const hint = asleep ? t("planner:translation.aiPaused") : has ? t("planner:translation.hint") : t("planner:translation.missing");
  return (
    <EditorCard
      className={className}
      icon={<Languages className="h-4 w-4" aria-hidden />}
      title={t("planner:translation.title")}
      hint={hint}
      tone="blue"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="shrink-0 text-base" aria-hidden>🇬🇧</span>
        <div className="min-w-0 flex-1 basis-48">
          <SmartInput
            value={value}
            onChange={setValue}
            placeholder={t("planner:translation.placeholder")}
            title={t("planner:translation.inputLabel")}
            maxLength={2000}
          />
        </div>
        <AsyncButton
          disabled={!value.trim() || value.trim() === current}
          className="h-11 shrink-0 rounded-full px-4"
          successToast={t("planner:translation.saved")}
          errorToast={t("planner:translation.failed")}
          onClick={async () => {
            await saveManualTranslationFn({
              data: { familyId, locale: "en", translation: value, item: { entityType, entityId, field: "label", text: source } },
            });
            await qc.invalidateQueries({ queryKey: ["content-translations"] });
          }}
        >
          {t("planner:translation.save")}
        </AsyncButton>
      </div>
      {!has && asleep ? (
        <Button
          type="button"
          variant="outline"
          className="mt-3 h-11 w-full rounded-full text-slate-700 opacity-80 grayscale"
          onClick={() => setPauseOpen(true)}
        >
          <Moon className="mr-2 h-4 w-4" aria-hidden />
          {t("planner:translation.asleep")}
        </Button>
      ) : null}
      {!has && !asleep ? (
        <AsyncButton
          variant="outline"
          className="mt-3 h-11 w-full rounded-full"
          errorToast={t("planner:translation.failed")}
          onClick={async () => {
            const res = (await translateContentFn({
              data: { familyId, locale: "en", items: [{ entityType, entityId, field: "label", text: source }] },
            })) as { written: number; reason?: string };
            if (res.reason === "ai-paused") {
              await ctx.refetch();
              return;
            }
            if (res.written) {
              await qc.invalidateQueries({ queryKey: ["content-translations"] });
              const { toast } = await import("sonner");
              toast.success(t("planner:translation.autoDone"));
            } else {
              throw new Error(t("planner:translation.autoNothing"));
            }
          }}
        >
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          {t("planner:translation.auto")}
          <span className="ml-2 text-sm font-normal text-slate-600">· {t("planner:translation.free")}</span>
        </AsyncButton>
      ) : null}
      <MasterPauseDrawer
        open={pauseOpen}
        onOpenChange={setPauseOpen}
        pausedUntil={ctx.data.aiPausedUntil}
        onChanged={() => void ctx.refetch()}
      />
    </EditorCard>
  );
}
