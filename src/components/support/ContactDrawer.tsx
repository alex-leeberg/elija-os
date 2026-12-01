/**
 * ContactDrawer — the public way to reach a human.
 *
 * Same content as the crawlable `/p/kontakt` page: the form first, then the
 * CMS info panel (address, response time, what we usually help with). Both
 * surfaces share `ContactForm` and `ContactInfoPanel`, so the copy can never
 * drift apart.
 */
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Mail } from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { noDragProps, useFinePointer } from "@/hooks/useFinePointer";
import { ContactForm } from "@/components/support/ContactForm";
import { ContactInfoPanel } from "@/components/support/ContactInfoPanel";
import { FounderSectionEditButton } from "@/components/founder/FounderPageEdit";
import { CMS_PUBLIC_CONTENT_UPDATED } from "@/lib/cms/cmsContentEvents";
import type { CmsPagePayload } from "@/lib/cms.types";
import { fetchPublicCmsPage } from "@/server/cms.functions";

export function ContactDrawer({
  open,
  onOpenChange,
  /** Raised layers for surfaces that already float above the shell. */
  overlayClassName = "z-[145]",
  contentClassName = "z-[150]",
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  overlayClassName?: string;
  contentClassName?: string;
}) {
  const { t, i18n } = useTranslation(["support"]);
  const finePointer = useFinePointer();
  const locale = i18n.resolvedLanguage === "en" ? "en" : "de";
  const load = useServerFn(fetchPublicCmsPage);
  const [page, setPage] = useState<CmsPagePayload | null>(null);

  useEffect(() => {
    if (!open) return;
    const reload = () => {
      void load({ data: { slug: "kontakt", locale } })
        .then((next) => setPage(next as CmsPagePayload | null))
        .catch(() => setPage(null));
    };
    reload();
    window.addEventListener(CMS_PUBLIC_CONTENT_UPDATED, reload);
    return () => window.removeEventListener(CMS_PUBLIC_CONTENT_UPDATED, reload);
  }, [load, locale, open]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        overlayClassName={overlayClassName}
        className={`${contentClassName} max-h-[90svh]`}
      >
        <DrawerHeader className="text-left">
          <DrawerTitle className="flex items-center gap-2">
            <FounderSectionEditButton
              target={{ slug: "kontakt", locale, collection: page?.collection ?? "page" }}
              exists={Boolean(page)}
            />
            <Mail className="h-5 w-5 text-primary" aria-hidden />
            {t("support:contact.title")}
          </DrawerTitle>
          <DrawerDescription>{t("support:contact.description")}</DrawerDescription>
        </DrawerHeader>

        <div
          {...noDragProps(finePointer)}
          className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-10 sm:px-6"
        >
          <ContactForm resetToken={open} />
          <ContactInfoPanel page={page} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
