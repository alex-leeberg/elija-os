import { normalizeBrainColumns, normalizeScienceTopics, type BrainColumnKey, type ScienceTopicKey } from "./brainTaxonomy";

export type BrainOverviewMetrics = {
  studyCount: number;
  topicCount: number;
  taskCount: number;
  regionCount: number;
  topics: ScienceTopicKey[];
  columns: BrainColumnKey[];
  studies: BrainStudyPreview[];
  agents: BrainAgentPreview[];
};

export type BrainStudyPreview = {
  slug: string;
  title: string;
  coverUrl: string | null;
};

export type BrainAgentPreview = {
  slug: string;
  title: string;
  isLlm: boolean;
  column: BrainColumnKey;
};

export type AgentVisibility = { enabled?: boolean; category?: string | null };

/** One definition shared by the Brain register, board header and settings. */
export function isVisibleActiveAgent(agent: AgentVisibility): boolean {
  return agent.enabled === true && agent.category !== "roadmap";
}

export function representativeDemoAgentGoals<T extends { enabled?: boolean }>(
  goals: readonly T[],
  isDemo: boolean,
): Array<T & { enabled: boolean }> {
  return goals.map((goal) => ({ ...goal, enabled: isDemo ? true : goal.enabled === true }));
}

export function brainOverviewMetrics(input: {
  publishedStudies: readonly { slug?: string; title?: string; coverUrl?: string | null; primaryCategory: string | null; categories: readonly string[] }[];
  agentGoals: readonly { slug?: string; title?: string; brainRegion: string | null; enabled?: boolean; isLlm?: boolean; category?: string | null }[];
}): BrainOverviewMetrics {
  const topics = new Set<string>();
  for (const study of input.publishedStudies) {
    if (study.primaryCategory) topics.add(study.primaryCategory);
    for (const category of study.categories) if (category) topics.add(category);
  }
  const regions = new Set(
    input.agentGoals.map((goal) => goal.brainRegion?.trim()).filter((value): value is string => Boolean(value)),
  );
  return {
    studyCount: input.publishedStudies.length,
    topicCount: topics.size,
    taskCount: input.agentGoals.filter(isVisibleActiveAgent).length,
    regionCount: regions.size,
    topics: normalizeScienceTopics(Array.from(topics)),
    columns: normalizeBrainColumns(input.agentGoals.map((goal) => goal.brainRegion)),
    studies: input.publishedStudies.flatMap((study) =>
      study.slug && study.title ? [{ slug: study.slug, title: study.title, coverUrl: study.coverUrl ?? null }] : [],
    ),
    agents: input.agentGoals.flatMap((goal) =>
      isVisibleActiveAgent(goal) && goal.slug && goal.title
        ? [{ slug: goal.slug, title: goal.title, isLlm: goal.isLlm === true, column: normalizeBrainColumns([goal.brainRegion])[0] ?? "infra" }]
        : [],
    ),
  };
}