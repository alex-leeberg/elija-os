import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  extractConceptMetadata,
  resolveAiProposal,
} from "./aiOrchestrator.server";

const ExtractSchema = z.object({
  accessToken: z.string().min(1),
  conceptId: z.string().uuid().nullable(),
  conceptLabel: z.string().max(200),
  behaviorNotes: z.string().min(4).max(4000),
  current: z.object({
    locationId: z.string().uuid().nullable(),
    cognitiveLoadInt: z.union([z.literal(1), z.literal(2), z.literal(3), z.null()]),
    energyImpact: z.enum(["charge", "drain", "neutral"]).nullable(),
    hyperfocusRisk: z.boolean(),
    requiresTransitionSupport: z.boolean(),
  }),
});

const ResolveSchema = z.object({
  accessToken: z.string().min(1),
  proposalId: z.string().uuid(),
  status: z.enum(["accepted", "partially_accepted", "rejected"]),
  acceptedFields: z.array(z.string().min(1).max(60)).max(10),
});

export const extractConceptMetadataFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ExtractSchema.parse(data))
  .handler(async ({ data }) => extractConceptMetadata(data));

export const resolveAiProposalFn = createServerFn({ method: "POST" })
  .inputValidator((data) => ResolveSchema.parse(data))
  .handler(async ({ data }) => resolveAiProposal(data));
