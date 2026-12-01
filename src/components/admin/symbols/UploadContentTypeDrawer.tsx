/**
 * UploadContentTypeDrawer.tsx — the privacy declaration before an upload.
 *
 * The user must say what they are uploading. Externally generated AI artwork
 * stays shareable; a personal photo permanently blocks the set from the
 * community store. Dismissing the drawer cancels the upload — we never guess.
 */

import { useTranslation } from "react-i18next";
import { Camera, Sparkles } from "lucide-react";

import { layerClass } from "@elija-os/core/ui/layers";

import {
  // Nested: this declaration always opens on top of an editor drawer.
  DrawerNestedRoot,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export function UploadContentTypeDrawer({
  open,
  onOpenChange,
  fileName,
  onChoose,
  elevated = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileName: string | null;
  onChoose: (contentType: "ai_based" | "personal_photo") => void;
  /** Opened on top of the activity/step editor: lift above those layers. */
  elevated?: boolean;
}) {
  const { t } = useTranslation(["symbols"]);

  return (
    <DrawerNestedRoot open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        className={
          elevated ? `${layerClass("uploadDeclaration", "content")} max-h-[80vh]` : "max-h-[80vh]"
        }
        overlayClassName={elevated ? layerClass("uploadDeclaration", "overlay") : undefined}
      >
        <DrawerHeader className="text-left">
          <DrawerTitle>{t("symbols:store.declaration.title")}</DrawerTitle>
          <DrawerDescription>
            {fileName
              ? t("symbols:store.declaration.descriptionWithFile", { file: fileName })
              : t("symbols:store.declaration.description")}
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 px-4 pb-6">
          <button
            type="button"
            onClick={() => onChoose("ai_based")}
            className="flex w-full items-start gap-3 rounded-2xl border border-border bg-background p-4 text-left hover:bg-accent"
          >
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-foreground">
                {t("symbols:store.declaration.aiBased")}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {t("symbols:store.declaration.aiBasedHint")}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onChoose("personal_photo")}
            className="flex w-full items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left hover:bg-amber-100"
          >
            <Camera className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-foreground">
                {t("symbols:store.declaration.personalPhoto")}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {t("symbols:store.declaration.personalPhotoHint")}
              </span>
            </span>
          </button>
        </div>
      </DrawerContent>
    </DrawerNestedRoot>
  );
}
