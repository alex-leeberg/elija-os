/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { brainOverviewMetrics, representativeDemoAgentGoals, type BrainOverviewMetrics } from "@/lib/brain/brainOverview";
import { stableDailySelection } from "@/lib/brain/stableDailySelection";
import { elijaDayKey, now as berlinNow } from "@/lib/time/berlinNow";
import { scienceMediaPassthroughPath } from "@elija-os/core/images/storagePath";
import { isDemoSandboxFamily } from "@/lib/demo/sandboxPolicy";
import { getVerifiedAdminFamily } from "./plannerSync.server";

export const getBrainOverviewFn = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ accessToken: z.string().min(1) }).parse(data))
  .handler(async ({ data }): Promise<BrainOverviewMetrics> => {
    const admin = await getVerifiedAdminFamily(data.accessToken);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const client = supabaseAdmin as any;
    const [{ data: studies, error: studiesError }, { data: goals, error: goalsError }] =
      await Promise.all([
        client
          .from("science_studies")
          .select("slug, title, cover_image_path, primary_category, categories")
          .eq("locale", "de")
          .eq("status", "published"),
        client
          .from("agent_goals")
          .select("slug, title, brain_region, enabled, is_llm, category")
          .eq("family_id", admin.familyId)
          .eq("is_deleted", false),
      ]);
    if (studiesError || goalsError) throw new Error("brain-overview-load-failed");
    const metrics = brainOverviewMetrics({
      publishedStudies: (studies ?? []).map((row: any) => ({
        slug: row.slug,
        title: row.title,
        coverUrl: row.cover_image_path ? scienceMediaPassthroughPath(row.cover_image_path) : null,
        primaryCategory: row.primary_category ?? null,
        categories: Array.isArray(row.categories) ? row.categories : [],
      })),
      agentGoals: representativeDemoAgentGoals<{
        slug: string;
        title: string;
        brainRegion: string | null;
        enabled: boolean;
        isLlm: boolean;
        category: string | null;
      }>((goals ?? []).map((row: any) => ({
          slug: row.slug,
          title: row.title,
          brainRegion: row.brain_region ?? null,
          enabled: Boolean(row.enabled),
          isLlm: Boolean(row.is_llm),
          category: row.category ?? null,
        })), isDemoSandboxFamily(admin.familyId)).filter((row) => row.enabled),
    });
    const dayKey = elijaDayKey(berlinNow());
    return {
      ...metrics,
      studies: stableDailySelection(metrics.studies, (study) => study.slug, dayKey),
      agents: stableDailySelection(metrics.agents, (agent) => agent.slug, dayKey),
    };
  });