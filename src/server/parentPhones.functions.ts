import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  addParentPhone,
  listParentPhones,
  removeParentPhone,
} from "./parentPhones.server";

const AccessSchema = z.object({ accessToken: z.string().min(1) });

const AddSchema = AccessSchema.extend({
  phoneE164: z.string().min(7).max(20),
  displayName: z.string().max(80).optional().nullable(),
  twilioNumber: z.string().max(20).optional().nullable(),
});

const RemoveSchema = AccessSchema.extend({
  linkId: z.string().uuid(),
});

export const listParentPhonesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AccessSchema.parse(data))
  .handler(async ({ data }) => listParentPhones(data.accessToken));

export const addParentPhoneFn = createServerFn({ method: "POST" })
  .inputValidator((data) => AddSchema.parse(data))
  .handler(async ({ data }) =>
    addParentPhone(data.accessToken, {
      phoneE164: data.phoneE164,
      displayName: data.displayName ?? null,
      twilioNumber: data.twilioNumber ?? null,
    }),
  );

export const removeParentPhoneFn = createServerFn({ method: "POST" })
  .inputValidator((data) => RemoveSchema.parse(data))
  .handler(async ({ data }) => removeParentPhone(data.accessToken, data.linkId));
