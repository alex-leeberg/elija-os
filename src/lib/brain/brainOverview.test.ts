import { describe, expect, it } from "vitest";
import { brainOverviewMetrics, isVisibleActiveAgent, representativeDemoAgentGoals } from "./brainOverview";

describe("brainOverviewMetrics", () => {
  it("counts real published material without inventing online states", () => {
    expect(
      brainOverviewMetrics({
        publishedStudies: [
          { primaryCategory: "body", categories: ["body", "focus"] },
          { primaryCategory: "brain", categories: ["focus"] },
        ],
        agentGoals: [
          { brainRegion: "Memory", enabled: true },
          { brainRegion: "Memory", enabled: true },
          { brainRegion: "Executive", enabled: true },
        ],
      }),
    ).toEqual({
      studyCount: 2,
      topicCount: 3,
      taskCount: 3,
      regionCount: 2,
      topics: ["body", "brain", "focus"],
      columns: ["executive", "memory"],
      studies: [],
      agents: [],
    });
  });
});

describe("isVisibleActiveAgent", () => {
  it("excludes disabled and roadmap modules from every visible counter", () => {
    expect(isVisibleActiveAgent({ enabled: true, category: "active" })).toBe(true);
    expect(isVisibleActiveAgent({ enabled: false, category: "active" })).toBe(false);
    expect(isVisibleActiveAgent({ enabled: true, category: "roadmap" })).toBe(false);
  });
});

describe("representativeDemoAgentGoals", () => {
  it("represents existing demo modules as active without inventing rows", () => {
    const goals = [{ slug: "one", enabled: false }, { slug: "two", enabled: true }];
    expect(representativeDemoAgentGoals(goals, true)).toEqual([
      { slug: "one", enabled: true },
      { slug: "two", enabled: true },
    ]);
    expect(representativeDemoAgentGoals(goals, false)).toEqual(goals);
  });
});