import { describe, expect, it } from "vitest";
import { computeConfidence } from "../src/physics/confidence";

const deg = (d: number): number => (d * Math.PI) / 180;

describe("computeConfidence", () => {
  it("straight low-spin direct shot is high confidence with 7cm ring", () => {
    const c = computeConfidence(deg(10), 0, false);
    expect(c.level).toBe("high");
    expect(c.uncertaintyRadius).toBeCloseTo(0.07, 5);
  });

  it("45° cut is medium confidence with 15cm ring", () => {
    const c = computeConfidence(deg(45), 0, false);
    expect(c.level).toBe("medium");
    expect(c.uncertaintyRadius).toBeCloseTo(0.15, 5);
  });

  it("70° cut is low confidence with 25cm ring", () => {
    const c = computeConfidence(deg(70), 0, false);
    expect(c.level).toBe("low");
    expect(c.uncertaintyRadius).toBeCloseTo(0.25, 5);
  });

  it("high spin bumps a straight shot to medium", () => {
    expect(computeConfidence(deg(10), 0.6, false).level).toBe("medium");
    expect(computeConfidence(deg(10), -0.6, false).level).toBe("medium");
  });

  it("bank shot alone bumps a straight low-spin shot to medium", () => {
    expect(computeConfidence(deg(10), 0, true).level).toBe("medium");
  });

  it("bank + high spin is low confidence", () => {
    expect(computeConfidence(deg(10), 0.7, true).level).toBe("low");
  });

  it("threshold boundaries: 30° is medium, just under is high", () => {
    expect(computeConfidence(deg(29.9), 0, false).level).toBe("high");
    expect(computeConfidence(deg(30), 0, false).level).toBe("medium");
  });

  it("threshold boundaries: 60° is medium, just over is low", () => {
    expect(computeConfidence(deg(60), 0, false).level).toBe("medium");
    expect(computeConfidence(deg(60.1), 0, false).level).toBe("low");
  });

  it("spin threshold: |spinTop|=0.5 is medium, just under is high", () => {
    expect(computeConfidence(deg(10), 0.49, false).level).toBe("high");
    expect(computeConfidence(deg(10), 0.5, false).level).toBe("medium");
  });

  it("treats negative cut angle as absolute", () => {
    expect(computeConfidence(-deg(70), 0, false).level).toBe("low");
  });
});
