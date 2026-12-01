import { useTranslation } from "react-i18next";

import { unreadBadgeLabel } from "@elija-os/core/support/unreadThreads";

import { cn } from "@/lib/utils";

/** Blue dot with the unread count; number + label, never colour alone. */
export function UnreadDot({ count, className }: { count: number; className?: string }) {
  const { t } = useTranslation("support");
  const label = unreadBadgeLabel(count);
  if (!label) return null;
  return (
    <span
      role="status"
      aria-label={t("inbox.unreadLabel", { count })}
      className={cn(
        "inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#0088F2] px-1.5 text-sm font-semibold text-white shadow-sm ring-2 ring-white",
        className,
      )}
    >
      {label}
    </span>
  );
}
