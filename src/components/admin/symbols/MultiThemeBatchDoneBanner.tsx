import { Check, Images } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ParentTalkBannerShell } from "@/components/kid/ParentTalkBannerShell";
import { UniversalIcon } from "@/components/admin/UniversalIcon";
import { Button } from "@/components/ui/button";

export function MultiThemeBatchDoneBanner({ label, pictures, onView, onDismiss }: {
  label: string;
  pictures: readonly { setId: string; url: string | null }[];
  onView: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation(["symbols", "common"]);
  if (!pictures.length) return null;
  return <ParentTalkBannerShell
    fromBear={false}
    avatarUrl={null}
    title={t("symbols:batchReady.title")}
    onDismiss={onDismiss}
    dismissLabel={t("common:close")}
    leadingVisual={<span className="grid h-14 w-14 shrink-0 grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-lg" aria-hidden>
      {pictures.slice(0, 4).map(({ setId, url }) => <UniversalIcon key={setId} source={{ kind: "routine", symbol: "Image" }} imageUrl={url} size="sm" className="h-full w-full rounded-sm" />)}
    </span>}
  >
    <span className="block break-words">{t("symbols:batchReady.count", { count: pictures.length })}</span>
    <span className="mt-1 block line-clamp-2 break-words font-semibold text-elija-void">{label}</span>
    <span className="mt-2 flex flex-wrap gap-2">
      <Button className="min-h-11 rounded-full bg-elija-void text-elija-foreground hover:bg-elija-void/90" onClick={onView}><Images className="mr-2 h-4 w-4" />{t("symbols:batchReady.view")}</Button>
      <Button variant="outline" className="min-h-11 rounded-full border-elija-void/30 text-elija-void" onClick={onDismiss}><Check className="mr-2 h-4 w-4" />{t("symbols:batchReady.acknowledge")}</Button>
    </span>
  </ParentTalkBannerShell>;
}