/**
 * ParentMessageBanner — shown on the Kid View only when the tablet refused to
 * play a parent message by itself (no touch yet). One big tap plays it.
 */
import { MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ParentTalkBannerShell } from "@/components/kid/ParentTalkBannerShell";
import type { PendingParentMessage } from "@/lib/kid/useParentTalkReceiver";

export function ParentMessageBanner({
  message,
  onPlay,
  onDismiss,
}: {
  message: PendingParentMessage;
  onPlay: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation(["live"]);
  const fromBear = message.kind === "bear";
  return (
    <ParentTalkBannerShell
      fromBear={fromBear}
      avatarUrl={message.senderAvatarUrl}
      title={
        fromBear
          ? t("live:parentTalk.kid.fromBear")
          : t("live:parentTalk.kid.fromParent", { name: message.senderName ?? "" })
      }
      onPress={onPlay}
      onDismiss={onDismiss}
      dismissLabel={t("live:parentTalk.kid.dismiss")}
    >
      <span className="flex items-center gap-1">
        <MessageCircle className="h-4 w-4 shrink-0" aria-hidden />
        {t("live:parentTalk.kid.tapToHear")}
      </span>
    </ParentTalkBannerShell>
  );
}
