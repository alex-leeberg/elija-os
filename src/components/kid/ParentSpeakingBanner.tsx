/**
 * ParentSpeakingBanner — shown on the Kid View while a bear announcement or a
 * family voice message plays. Same banner as "tap to hear", but wordless:
 * only who is speaking plus the Talker's green speaking wave.
 */
import { useTranslation } from "react-i18next";

import { ParentTalkBannerShell } from "@/components/kid/ParentTalkBannerShell";
import { TalkSpeakingWave } from "@/components/kid/TalkSpeakingWave";
import type { PendingParentMessage } from "@/lib/kid/useParentTalkReceiver";

export function ParentSpeakingBanner({ message }: { message: PendingParentMessage }) {
  const { t } = useTranslation(["live"]);
  const fromBear = message.kind === "bear";
  const label = fromBear
    ? t("live:parentTalk.kid.bearSpeaking")
    : t("live:parentTalk.kid.parentSpeaking", { name: message.senderName ?? "" });
  if (message.demoNotice) {
    return (
      <ParentTalkBannerShell
        fromBear={false}
        avatarUrl={message.senderAvatarUrl}
        title={t("live:parentTalk.kid.demoTitle", { name: message.senderName ?? "" })}
      >
        {t("live:parentTalk.kid.demoBody")}
      </ParentTalkBannerShell>
    );
  }
  return (
    <ParentTalkBannerShell fromBear={fromBear} avatarUrl={message.senderAvatarUrl}>
      <TalkSpeakingWave active label={label} className="h-12 justify-start gap-1.5 sm:h-14" />
    </ParentTalkBannerShell>
  );
}
