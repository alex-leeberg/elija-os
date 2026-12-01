/**
 * KidViewAvatarButton — the child's face right next to the bear logo.
 *
 * Why it exists: the parent often edits the plan from the child's iPad and then
 * has to scroll all the way up to find the view switch. The header is sticky,
 * so a circle up here is always one tap away — and it personalises the app
 * (and is the natural place a second child will land later).
 *
 * No photo in the child profile → the same blue kid-face button that has always
 * been the switch. Never the demo's amber beacon: that beacon belongs to the
 * pill next to the page headline, and two beacons would cancel each other out.
 */
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Baby } from "lucide-react";
import { useTranslation } from "react-i18next";

import { getFreshAccessToken } from "@/lib/sync/adminAuthToken";
import { cn } from "@/lib/utils";
import { getChildProfileFn } from "@/server/childProfile.functions";

/** Shared visual treatment for the bear + child pair in the admin header. */
export const HEADER_TEAM_AVATAR_CLASS =
  "h-8 w-8 rounded-full border border-border bg-background ring-1 ring-foreground/20 ring-offset-1 ring-offset-background shadow-sm";

/** Same 32px control geometry and invisible 44px vertical reach as the nav. */
export const HEADER_TEAM_ACTION_CLASS =
  "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function useHeaderChildProfile(): { name: string | null; photoUrl: string | null } {
  const loadProfile = useServerFn(getChildProfileFn);

  const { data } = useQuery({
    queryKey: ["child-profile", "header"],
    // A signed avatar URL is short-lived, so refresh it well before it expires
    // — but never on every navigation: a flickering face reads as a bug.
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) return null;
      try {
        const profile = (await loadProfile({ data: { accessToken } })) as {
          displayName?: string | null;
          photoUrl?: string | null;
        } | null;
        return {
          name: profile?.displayName?.trim() || null,
          photoUrl: profile?.photoUrl ?? null,
        };
      } catch {
        return null;
      }
    },
  });

  return data ?? { name: null, photoUrl: null };
}

export function KidViewAvatarButton({ className }: { className?: string }) {
  const { t } = useTranslation(["live"]);
  const navigate = useNavigate();
  const label = t("live:routing.switchToKidView");
  const data = useHeaderChildProfile();

  const photoUrl = data?.photoUrl ?? null;

  return (
    <button
      type="button"
      onClick={() => void navigate({ to: "/admin/live", search: { view: "kid" } })}
      aria-label={label}
      title={label}
      className={HEADER_TEAM_ACTION_CLASS}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt=""
          className={cn(
            HEADER_TEAM_AVATAR_CLASS,
            "object-cover",
            className,
          )}
        />
      ) : (
        <span
          className={cn(
            HEADER_TEAM_AVATAR_CLASS,
            "flex items-center justify-center bg-primary text-primary-foreground",
            className,
          )}
        >
          <Baby className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </span>
      )}
    </button>
  );
}
