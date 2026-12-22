import { describe, expect, it } from "vitest";
import { gradeShortAnswerLocally, sanitizeSourceIds } from "./generate";

describe("AI grounding & local rubric grader", () => {
  it("strips invalid/hallucinated chunk IDs and falls back cleanly", () => {
    const valid = new Set(["s1", "s2", "s3"]);
    expect(sanitizeSourceIds(["[s2]", "s99", "s2", "s1"], valid, "s1")).toEqual([
      "s2",
      "s1",
    ]);
    expect(sanitizeSourceIds(["s999"], valid, "s1")).toEqual(["s1"]);
  });

  it("grades English and Filipino short answers accurately against rubric points", () => {
    const enResult = gradeShortAnswerLocally({
      language: "en",
      rubricPoints: [
        "Electron carriers NADH and FADH2 transfer electrons toward oxygen",
        "Complexes I, III, and IV pump protons into the intermembrane space",
        "Protons flow back through ATP synthase to phosphorylate ADP into ATP",
      ],
      studentAnswer:
        "NADH and FADH2 pass electrons along the chain to oxygen. Complexes I, III, and IV pump protons into the intermembrane space, and those protons flow back through ATP synthase to phosphorylate ADP into ATP.",
    });

    expect(enResult.score).toBe(100);
    expect(enResult.matchedPoints).toHaveLength(3);
    expect(enResult.missedPoints).toHaveLength(0);
    expect(enResult.gradedBy).toBe("local_rubric");

    const filResult = gradeShortAnswerLocally({
      language: "fil",
      rubricPoints: [
        "Pumayag sina Aguinaldo na magpatapon sa Hong Kong kapalit ng 800,000 piso at reporma",
        "Walang lubos na pagtitiwala ang magkabilang panig",
      ],
      studentAnswer:
        "Pumayag si Aguinaldo na magpatapon sa Hong Kong kapalit ng 800,000 piso at reporma.",
    });

    expect(filResult.score).toBe(50);
    expect(filResult.matchedPoints).toHaveLength(1);
    expect(filResult.missedPoints).toHaveLength(1);
  });
});
