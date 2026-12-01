/**
 * ContactForm — the one contact form in the product.
 *
 * Extracted from `ContactDrawer` so the crawlable `/p/kontakt` page and the
 * footer drawer render the exact same fields, in the same order, with the same
 * copy. Spam is handled by signals the visitor never sees (honeypot + fill
 * duration + server-side scoring), not by a CAPTCHA — a parent typing
 * one-handed should not have to solve puzzles.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

import { AsyncButton } from "@/components/ui/async-button";
import { Label } from "@/components/ui/label";
import { SmartInput, SmartTextarea } from "@/components/ui/smart-input";
import { CONTACT_LIMITS } from "@elija-os/core/support/contactGuard";
import { submitContactForm } from "@/server/support.functions";

export function ContactForm({ resetToken }: { resetToken?: unknown }) {
  const { t, i18n } = useTranslation(["support"]);
  const send = useServerFn(submitContactForm);
  const mountedAt = useRef<number>(Date.now());

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [sent, setSent] = useState(false);

  // The drawer stays mounted between openings, so it hands us a token to reset
  // the "sent" state and the timing baseline.
  useEffect(() => {
    mountedAt.current = Date.now();
    setSent(false);
  }, [resetToken]);

  async function handleSend() {
    const result = await send({
      data: {
        name,
        email,
        subject,
        message,
        honeypot,
        elapsedMs: Date.now() - mountedAt.current,
        locale: i18n.resolvedLanguage === "en" ? "en" : "de",
      },
    });
    if (!result.ok) {
      toast.error(
        t(`support:contact.errors.${result.reason}`, t("support:contact.errors.storage")),
      );
      return;
    }
    setSent(true);
    setMessage("");
    setSubject("");
  }

  const canSend = email.trim().length > 3 && message.trim().length > 0;

  if (sent) {
    return (
      <div className="rounded-2xl border border-border glass-slate p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-foreground">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden />
          {t("support:contact.sentTitle")}
        </div>
        <p className="mt-2 text-base leading-relaxed text-slate-700">
          {t("support:contact.sentBody")}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="contact-name">{t("support:contact.name")}</Label>
        <SmartInput
          id="contact-name"
          autoComplete="name"
          title={t("support:contact.name")}
          maxLength={CONTACT_LIMITS.name}
          value={name}
          onChange={setName}
          className="h-11"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="contact-email">{t("support:contact.email")}</Label>
        <SmartInput
          id="contact-email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          title={t("support:contact.email")}
          maxLength={CONTACT_LIMITS.email}
          value={email}
          onChange={setEmail}
          className="h-11"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="contact-subject">{t("support:contact.subject")}</Label>
        <SmartInput
          id="contact-subject"
          title={t("support:contact.subject")}
          maxLength={CONTACT_LIMITS.subject}
          value={subject}
          onChange={setSubject}
          className="h-11"
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="contact-message">{t("support:contact.message")}</Label>
        <SmartTextarea
          value={message}
          onChange={setMessage}
          title={t("support:contact.message")}
          placeholder={t("support:contact.messagePlaceholder")}
          maxLength={CONTACT_LIMITS.message}
        />
      </div>

      {/* Honeypot: invisible to people, irresistible to bots. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-[-9999px] top-auto h-0 w-0 overflow-hidden"
      >
        <label htmlFor="contact-company">Company</label>
        <input
          id="contact-company"
          name="company"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <AsyncButton className="h-12 w-full" disabled={!canSend} onClick={handleSend}>
        {t("support:contact.submit")}
      </AsyncButton>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {t("support:contact.privacyNote")}
      </p>
    </div>
  );
}
