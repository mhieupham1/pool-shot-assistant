import { describe, expect, it } from "vitest";
import { computeReachableZone } from "../src/solver/reachability";

describe("computeReachableZone", () => {
  it("returns input unchanged when fewer than 3 points", () => {
    expect(computeReachableZone([])).toEqual([]);
    expect(computeReachableZone([{ x: 1, y: 2 }])).toEqual([{ x: 1, y: 2 }]);
    const two = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    expect(computeReachableZone(two)).toHaveLength(2);
  });

  it("returns the four corners of a square cluster", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 0.5, y: 0.5 },
      { x: 0.25, y: 0.75 },
    ];
    const hull = computeReachableZone(pts);
    expect(hull).toHaveLength(4);
    const xs = hull.map((p) => p.x).sort();
    const ys = hull.map((p) => p.y).sort();
    expect(xs).toEqual([0, 0, 1, 1]);
    expect(ys).toEqual([0, 0, 1, 1]);
  });

  it("collapses collinear points along the hull edge", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    const hull = computeReachableZone(pts);
    expect(hull).toHaveLength(4);
  });

  it("handles near-duplicate inputs without crashing", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 1e-12, y: 1e-12 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    const hull = computeReachableZone(pts);
    expect(hull.length).toBeGreaterThanOrEqual(3);
  });
});
