/**
 * MedicalDisclaimer — one honest line under any surface where health data is
 * entered or read (logbook, nutrition, somatogram).
 *
 * Elija OS records observations; it does not diagnose. Saying that where the
 * data is actually typed — not buried in the AGB — is both the legally clean
 * and the trustworthy option, and it protects a parent from over-reading a
 * chart on a hard day.
 */
import { useTranslation } from "react-i18next";

export function MedicalDisclaimer({ className }: { className?: string }) {
  const { t } = useTranslation(["support"]);
  return (
    <p
      className={`mx-auto max-w-2xl px-4 pb-6 text-center text-base leading-relaxed text-muted-foreground ${className ?? ""}`}
    >
      {t("support:disclaimer")}
    </p>
  );
}
