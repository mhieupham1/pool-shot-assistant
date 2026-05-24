import { describe, expect, it } from "vitest";
import {
  add,
  angleBetween,
  distance,
  dot,
  length,
  lineCircleIntersect,
  lineLineIntersect,
  normalize,
  perp,
  reflect,
  scale,
  sub,
} from "../src/physics/geometry";

describe("vector ops", () => {
  it("add / sub / scale / dot / length", () => {
    expect(add({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: 4, y: 6 });
    expect(sub({ x: 5, y: 6 }, { x: 1, y: 2 })).toEqual({ x: 4, y: 4 });
    expect(scale({ x: 2, y: -3 }, 2)).toEqual({ x: 4, y: -6 });
    expect(dot({ x: 1, y: 2 }, { x: 3, y: 4 })).toBe(11);
    expect(length({ x: 3, y: 4 })).toBe(5);
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it("normalize and perp", () => {
    expect(normalize({ x: 3, y: 4 }).x).toBeCloseTo(0.6, 6);
    expect(normalize({ x: 3, y: 4 }).y).toBeCloseTo(0.8, 6);
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    const p = perp({ x: 1, y: 0 });
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.y).toBeCloseTo(1, 9);
  });
});

describe("reflect", () => {
  it("reflects across a vertical surface", () => {
    const r = reflect({ x: 1, y: -1 }, { x: 0, y: 1 });
    expect(r.x).toBeCloseTo(1, 6);
    expect(r.y).toBeCloseTo(1, 6);
  });

  it("reflects across a 45° normal", () => {
    const n = { x: 1, y: 1 };
    const r = reflect({ x: 1, y: 0 }, n);
    expect(r.x).toBeCloseTo(0, 6);
    expect(r.y).toBeCloseTo(-1, 6);
  });
});

describe("lineCircleIntersect", () => {
  it("returns near intersection when segment passes through circle", () => {
    const hit = lineCircleIntersect(
      { x: -2, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 0 },
      1,
    );
    expect(hit).not.toBeNull();
    expect(hit!.x).toBeCloseTo(-1, 6);
    expect(hit!.y).toBeCloseTo(0, 6);
  });

  it("returns the tangent point when segment is tangent", () => {
    const hit = lineCircleIntersect(
      { x: -1, y: 1 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
      1,
    );
    expect(hit).not.toBeNull();
    expect(hit!.y).toBeCloseTo(1, 6);
  });

  it("returns null when the segment misses the circle", () => {
    expect(
      lineCircleIntersect(
        { x: -2, y: 2 },
        { x: 2, y: 2 },
        { x: 0, y: 0 },
        1,
      ),
    ).toBeNull();
  });
});

describe("lineLineIntersect", () => {
  it("returns the crossing point for transverse segments", () => {
    const hit = lineLineIntersect(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0.5, y: -1 },
      { x: 0.5, y: 1 },
    );
    expect(hit).not.toBeNull();
    expect(hit!.x).toBeCloseTo(0.5, 6);
    expect(hit!.y).toBeCloseTo(0, 6);
  });

  it("returns null for parallel segments", () => {
    expect(
      lineLineIntersect(
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ),
    ).toBeNull();
  });

  it("returns null for disjoint, non-parallel segments", () => {
    expect(
      lineLineIntersect(
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: -1 },
        { x: 2, y: 1 },
      ),
    ).toBeNull();
  });
});

describe("angleBetween", () => {
  it("90° rotation counter-clockwise is +π/2", () => {
    expect(angleBetween({ x: 1, y: 0 }, { x: 0, y: 1 })).toBeCloseTo(
      Math.PI / 2,
      6,
    );
  });

  it("90° rotation clockwise is -π/2", () => {
    expect(angleBetween({ x: 1, y: 0 }, { x: 0, y: -1 })).toBeCloseTo(
      -Math.PI / 2,
      6,
    );
  });

  it("opposite vectors are π", () => {
    expect(
      Math.abs(angleBetween({ x: 1, y: 0 }, { x: -1, y: 0 })),
    ).toBeCloseTo(Math.PI, 6);
  });
});
