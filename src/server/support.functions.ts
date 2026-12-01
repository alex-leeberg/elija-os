/**
 * support.functions.ts — server-function boundary for contact + Service Inbox.
 *
 * `submitContactForm` is deliberately public (a visitor has no account), so the
 * handler validates, rate-limits per IP and stores nothing on a bot verdict.
 * Every other function requires a super-admin access token.
 */

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { CONTACT_LIMITS } from "@elija-os/core/support/contactGuard";

import {
  countUnreadSupportThreads,
  getSupportThread,
  listSupportThreads,
  replyToSupportThread,
  setSupportThreadStatus,
  setSupportThreadsStatusBulk,
  submitContactMessage,
} from "./support.server";

const TokenSchema = z.object({ accessToken: z.string().min(1) });
const LocaleSchema = z.enum(["de", "en"]);

const ContactSchema = z.object({
  name: z.string().trim().max(CONTACT_LIMITS.name).default(""),
  email: z.string().trim().email().max(CONTACT_LIMITS.email),
  subject: z.string().trim().max(CONTACT_LIMITS.subject).default(""),
  message: z.string().trim().min(1).max(CONTACT_LIMITS.message),
  honeypot: z.string().max(200).optional(),
  elapsedMs: z.number().int().nonnegative().max(86_400_000).optional(),
  locale: LocaleSchema.default("de"),
});

export const submitContactForm = createServerFn({ method: "POST" })
  .inputValidator((data) => ContactSchema.parse(data))
  .handler(async ({ data }) => {
    const forwarded = getRequestHeader("x-forwarded-for") ?? null;
    const ip = forwarded ? (forwarded.split(",")[0] ?? "").trim() || null : null;
    return submitContactMessage(data, ip);
  });

export const fetchSupportThreads = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({ scope: z.enum(["inbox", "closed", "spam"]).default("inbox") }).parse(data),
  )
  .handler(async ({ data }) => listSupportThreads(data.accessToken, data.scope));

export const fetchSupportThread = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.extend({ threadId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => getSupportThread(data.accessToken, data.threadId));

export const updateSupportThreadStatus = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({
      threadId: z.string().uuid(),
      status: z.enum(["open", "pending", "closed"]),
      isSpam: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    setSupportThreadStatus(data.accessToken, data.threadId, data.status, data.isSpam),
  );

export const updateSupportThreadsStatusBulk = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({
      threadIds: z.array(z.string().uuid()).min(1).max(200),
      status: z.enum(["open", "pending", "closed"]),
      isSpam: z.boolean().optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    setSupportThreadsStatusBulk(data.accessToken, data.threadIds, data.status, data.isSpam),
  );

export const sendSupportReply = createServerFn({ method: "POST" })
  .inputValidator((data) =>
    TokenSchema.extend({
      threadId: z.string().uuid(),
      body: z.string().trim().min(1).max(CONTACT_LIMITS.message),
      locale: LocaleSchema.optional(),
    }).parse(data),
  )
  .handler(async ({ data }) =>
    replyToSupportThread(data.accessToken, data.threadId, data.body, data.locale),
  );

export const fetchSupportUnreadCount = createServerFn({ method: "POST" })
  .inputValidator((data) => TokenSchema.parse(data))
  .handler(async ({ data }) => countUnreadSupportThreads(data.accessToken));
