import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  applyBrainRuleProposal,
  dismissBrainRuleProposal,
  listPendingBrainRuleProposals,
} from "./brainRuleProposals.server";

const Access = z.object({ accessToken: z.string().min(1) });
const WithId = Access.extend({ proposalId: z.string().uuid() });

export const listBrainRuleProposalsFn = createServerFn({ method: "POST" })
  .inputValidator((d) => Access.parse(d))
  .handler(async ({ data }) => listPendingBrainRuleProposals(data.accessToken));

export const applyBrainRuleProposalFn = createServerFn({ method: "POST" })
  .inputValidator((d) => WithId.parse(d))
  .handler(async ({ data }) => applyBrainRuleProposal(data));

export const dismissBrainRuleProposalFn = createServerFn({ method: "POST" })
  .inputValidator((d) => WithId.parse(d))
  .handler(async ({ data }) => dismissBrainRuleProposal(data));
