import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  acceptSuggestion,
  dismissSuggestion,
  listActiveSuggestions,
} from "./suggestedActivityQueue.server";

const Access = z.object({ accessToken: z.string().min(1) });
const WithId = Access.extend({ id: z.string().uuid() });

export const listSuggestedActivitiesFn = createServerFn({ method: "POST" })
  .inputValidator((data) => Access.parse(data))
  .handler(async ({ data }) => listActiveSuggestions(data.accessToken));

export const acceptSuggestedActivityFn = createServerFn({ method: "POST" })
  .inputValidator((data) => WithId.parse(data))
  .handler(async ({ data }) => acceptSuggestion(data.accessToken, data.id));

export const dismissSuggestedActivityFn = createServerFn({ method: "POST" })
  .inputValidator((data) => WithId.parse(data))
  .handler(async ({ data }) => dismissSuggestion(data.accessToken, data.id));
