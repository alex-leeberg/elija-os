import { sendTemplateEmail, type SendTemplateEmailOptions } from "@/lib/email-templates/send-email";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Keep the inbox's stored/not-sent outcome without making audit writes send gates. */
export async function sendSupportEmail(
  template: "contact-received" | "support-reply",
  to: string,
  options: SendTemplateEmailOptions,
): Promise<boolean> {
  let status: "sent" | "suppressed" | "failed";
  let errorMessage: string | null = null;
  try {
    const result = await sendTemplateEmail(template, to, {
      ...options,
      from: process.env["ELIJA_SUPPORT_FROM"] ?? "Familie hinter Elija OS <hi@notify.elija.life>",
    });
    status = result.sent ? "sent" : "suppressed";
  } catch (error) {
    status = "failed";
    errorMessage = error instanceof Error ? error.message.slice(0, 1000) : "Email send failed";
    console.error("support email send failed", { template, error: errorMessage });
  }
  try {
    const { error } = await supabaseAdmin.from("email_send_log").insert({
      message_id: null,
      template_name: template,
      recipient_email: to,
      status,
      error_message: errorMessage,
    });
    if (error) console.error("support email audit failed", { code: error.code, message: error.message });
  } catch {
    console.error("support email audit unavailable");
  }
  return status === "sent";
}