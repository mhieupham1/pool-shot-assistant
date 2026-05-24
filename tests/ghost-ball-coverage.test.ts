import { describe, expect, it } from "vitest";
import { computeBallCoverage } from "../src/physics/ghost-ball";

describe("computeBallCoverage", () => {
  it("straight-on shot (cutAngle 0) → Bi nguyên, 100%", () => {
    const c = computeBallCoverage(0);
    expect(c.fraction).toBe(1);
    expect(c.percent).toBe(100);
    expect(c.label).toBe("Bi nguyên");
  });

  it("30° cut → 50% coverage, Bi nửa", () => {
    const c = computeBallCoverage(Math.PI / 6);
    expect(c.fraction).toBeCloseTo(0.5, 10);
    expect(c.percent).toBe(50);
    expect(c.label).toBe("Bi nửa");
  });

  it("90° cut → 0% coverage, Bi mỏng", () => {
    const c = computeBallCoverage(Math.PI / 2);
    expect(c.fraction).toBeCloseTo(0, 10);
    expect(c.percent).toBe(0);
    expect(c.label).toBe("Bi mỏng");
  });

  it("fraction exactly 0.95 → Bi nguyên (inclusive lower bound)", () => {
    // sin(cutAngle) = 0.05 → fraction = 0.95
    const c = computeBallCoverage(Math.asin(0.05));
    expect(c.fraction).toBeCloseTo(0.95, 10);
    expect(c.label).toBe("Bi nguyên");
  });

  it("fraction exactly 0.65 → Bi 3/4 (inclusive lower bound)", () => {
    const c = computeBallCoverage(Math.asin(0.35));
    expect(c.fraction).toBeCloseTo(0.65, 10);
    expect(c.label).toBe("Bi 3/4");
  });

  it("fraction exactly 0.35 → Bi nửa (inclusive lower bound)", () => {
    const c = computeBallCoverage(Math.asin(0.65));
    expect(c.fraction).toBeCloseTo(0.35, 10);
    expect(c.label).toBe("Bi nửa");
  });

  it("fraction just above 0.10 → Bi 1/4", () => {
    // sin = 0.89 → fraction = 0.11
    const c = computeBallCoverage(Math.asin(0.89));
    expect(c.fraction).toBeCloseTo(0.11, 10);
    expect(c.label).toBe("Bi 1/4");
  });

  it("fraction just below 0.10 → Bi mỏng", () => {
    // sin = 0.91 → fraction ≈ 0.09
    const c = computeBallCoverage(Math.asin(0.91));
    expect(c.fraction).toBeCloseTo(0.09, 10);
    expect(c.label).toBe("Bi mỏng");
  });

  it("clamps negative cutAngle to fraction 1 (Bi nguyên)", () => {
    // sin(-0.5) ≈ -0.479 → raw fraction ≈ 1.479 → clamped to 1
    const c = computeBallCoverage(-0.5);
    expect(c.fraction).toBe(1);
    expect(c.percent).toBe(100);
    expect(c.label).toBe("Bi nguyên");
  });

  it("keeps output in [0,1] when sin would push raw fraction out of range", () => {
    // cutAngle = 3π/2 → sin = -1 → raw fraction = 2 → clamped to 1
    const c = computeBallCoverage((3 * Math.PI) / 2);
    expect(c.fraction).toBe(1);
    expect(c.percent).toBe(100);
  });
});
