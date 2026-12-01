import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import type { ChildChoiceMode } from "@elija-os/core/kid/childChoiceMode";
import { TALK_PAUSE_ACTIONS, talkPauseActionKey, type TalkPauseActionId } from "@elija-os/core/talk/talkPauseActions";
import { visiblePauseActionIds } from "@elija-os/core/talk/pauseActionVisibility";
import { tileGapClass, tileGridClass, tileGridItemClass } from "@elija-os/core/kid/tileDensity";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "./KidSheet";
import { KidTile } from "./KidTile";
import { TALK_NAV_BUTTON } from "./talkDrawerStyle";

type KidPauseActionsProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: ChildChoiceMode;
  mediaControls: ReactNode;
  hasSteps: boolean;
  onFlow: () => void;
  onChoice: () => void;
  onDelay: () => Promise<boolean>;
  onSteps: () => void;
  onTalk: () => void;
  onCallParents: () => void;
  pictures?: Record<string, { url: string; altText: string }>;
  picturesKnown?: boolean;
};

export function KidPauseActions({
  open,
  onOpenChange,
  mode,
  mediaControls,
  hasSteps,
  onFlow,
  onChoice,
  onDelay,
  onSteps,
  onTalk,
  onCallParents,
  pictures,
  picturesKnown = false,
}: KidPauseActionsProps) {
  const { t } = useTranslation(["live"]);
  const [delayFailed, setDelayFailed] = useState(false);

  const leaveFor = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  const actions = useMemo(() => {
    const visible = new Set<TalkPauseActionId>(visiblePauseActionIds(mode, hasSteps));
    return TALK_PAUSE_ACTIONS.filter((action) => visible.has(action.id));
  }, [hasSteps, mode]);

  const labelOf = (id: TalkPauseActionId) => ({
    flow: t("live:kidControls.flow"),
    choice: t("live:kidChoice.veto"),
    delay: t("live:kidControls.later"),
    steps: t("live:microSteps.showMe"),
    talk: t("live:kidPause.talk"),
    parents: t("live:kidPause.parents"),
  })[id];

  const run = async (id: TalkPauseActionId) => {
    if (id === "delay") {
      setDelayFailed(false);
      const moved = await onDelay();
      if (!moved) setDelayFailed(true);
      return;
    }
    const action = { flow: onFlow, choice: onChoice, steps: onSteps, talk: onTalk, parents: onCallParents }[id];
    if (action) leaveFor(action);
  };

  return (
    <Drawer open={open} shouldScaleBackground={false} onOpenChange={onOpenChange}>
      <DrawerContent overlayClassName="z-[130]" className="z-[131] max-h-[92dvh] border-elija-line bg-elija-void text-elija-foreground">
        <div className="relative mx-auto flex w-full max-w-5xl items-center justify-center px-20 pt-5">
          <DrawerTitle className="min-w-0 text-center text-2xl font-semibold text-elija-foreground sm:text-3xl">
            {t("live:kidPause.title")}
          </DrawerTitle>
          <Button type="button" variant="ghost" className={`${TALK_NAV_BUTTON} absolute right-3 top-3`} onClick={() => onOpenChange(false)} aria-label={t("live:talk.close")}>
            <X className="h-9 w-9" strokeWidth={2.75} />
          </Button>
        </div>
        <div className="flex justify-center px-5 pt-3">{mediaControls}</div>
        <div className="mx-auto w-full max-w-5xl overflow-y-auto px-5 pb-10 pt-5">
          <div className={`grid ${tileGridClass(actions.length)} ${tileGapClass(actions.length)}`}>
            {actions.map((action, index) => (
              <KidTile
                key={action.key}
                count={actions.length}
                label={labelOf(action.id)}
                symbolKey={action.symbolKey}
                glyph={action.glyph}
                imageUrl={pictures?.[talkPauseActionKey(action.id)]?.url ?? null}
                pictureKnown={picturesKnown}
                className={tileGridItemClass(actions.length, index)}
                onClick={() => run(action.id)}
              />
            ))}
          </div>
          {delayFailed ? <p role="status" className="pt-4 text-center text-base text-elija-foreground">{t("live:kidControls.laterFailed")}</p> : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}