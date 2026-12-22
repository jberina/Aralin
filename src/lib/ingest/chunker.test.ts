import { describe, expect, it } from "vitest";
import { chunkSourceText, countWords, MAX_CHUNK_COUNT } from "./chunker";

describe("chunkSourceText", () => {
  it("creates deterministic s1, s2, ... chunk IDs and preserves markdown headings", () => {
    const sample = `
# Cellular Respiration

Glycolysis takes place in the cytosol of cells and splits glucose into two pyruvate molecules, producing 2 net ATP and 2 NADH through substrate-level phosphorylation without requiring oxygen.

## Citric Acid Cycle

The citric acid cycle runs in the mitochondrial matrix. Acetyl-CoA condenses with oxaloacetate to form citrate, which is oxidized back to oxaloacetate while producing NADH, FADH2, ATP, and CO2.
`;

    const result = chunkSourceText(sample);
    expect(result.chunks.length).toBeGreaterThanOrEqual(2);
    expect(result.chunks[0].id).toBe("s1");
    expect(result.chunks[1].id).toBe("s2");
    expect(result.chunks[0].heading).toBe("Cellular Respiration");
    expect(result.chunks[1].heading).toBe("Citric Acid Cycle");
    expect(result.suggestedTitle).toBe("Cellular Respiration");
    expect(result.truncated).toBe(false);
  });

  it("enforces max chunk and max word caps cleanly", () => {
    const paragraph = Array(80).fill("mitochondria").join(" ") + ".";
    const hugeDoc = Array(250).fill(paragraph).join("\n\n");

    const result = chunkSourceText(hugeDoc);
    expect(result.truncated).toBe(true);
    expect(result.wordCount).toBeLessThanOrEqual(15_000);
    expect(result.chunks.length).toBeLessThanOrEqual(MAX_CHUNK_COUNT);
    expect(result.chunks[0].id).toBe("s1");
  });

  it("counts words reliably", () => {
    expect(countWords("   ")).toBe(0);
    expect(countWords("Understand fast. Retain longer.")).toBe(4);
  });
});
