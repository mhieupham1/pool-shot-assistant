import { describe, expect, it } from "vitest";
import {
  BALL_RADIUS,
  POCKET_POSITIONS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from "../src/physics/constants";
import { distance } from "../src/physics/geometry";
import { simulateShot, stepBall } from "../src/physics/trajectory";
import type { Scene, Shot } from "../src/types";

const r = BALL_RADIUS;

function ball(x: number, y: number) {
  return { pos: { x, y }, radius: r };
}

function shot(power: number, spinTop: number): Shot {
  return { angle: 0, power, spinTop, confidence: "high" };
}

describe("simulateShot — straight stun pots object", () => {
  it("object ball reaches the corner pocket on a straight-on stun shot", () => {
    const scene: Scene = {
      cueBall: ball(1.0, 1.0),
      objectBall: ball(0.5, 0.5),
      selectedPocket: 0,
      targetPoint: POCKET_POSITIONS[0]!,
    };
    const result = simulateShot(scene, shot(0.5, 0));
    expect(result.potted).toBe(true);
    const lastObj = result.objectTraj[result.objectTraj.length - 1]!;
    expect(distance(lastObj, POCKET_POSITIONS[0]!)).toBeLessThan(0.06);
  });
});

describe("simulateShot — draw retracts the cue ball", () => {
  it("after a full draw the cue ends further from the object than it started", () => {
    const C = { x: 1.27, y: 1.1 };
    const O = { x: 1.27, y: 0.6 };
    const P = POCKET_POSITIONS[1]!; // top-middle pocket (1.27, 0)
    const scene: Scene = {
      cueBall: { pos: C, radius: r },
      objectBall: { pos: O, radius: r },
      selectedPocket: 1,
      targetPoint: P,
    };
    const result = simulateShot(scene, shot(0.3, -1));

    const startDist = distance(C, O);
    let maxDist = 0;
    for (const p of result.cueTraj) {
      const d = distance(p, O);
      if (d > maxDist) maxDist = d;
    }
    expect(maxDist).toBeGreaterThan(startDist);
  });
});

describe("stepBall — cushion bounce", () => {
  it("flips the normal velocity component and preserves the tangential component", () => {
    // 45° incidence on the bottom cushion (y = BALL_RADIUS).
    const start = { x: 0.6, y: BALL_RADIUS + 0.02 };
    const vel = { x: 3, y: -3 };
    const result = stepBall(start, vel, 0.05);
    // After bounce: tangential x preserved, normal y reversed (and scaled by restitution).
    expect(result.vel.x).toBeGreaterThan(0);
    expect(result.vel.y).toBeGreaterThan(0);
    expect(result.vel.x).toBeCloseTo(3, 0); // within ±0.5
    expect(result.vel.y).toBeCloseTo(3 * 0.7, 0); // within ±0.5
    expect(result.pos.y).toBeGreaterThanOrEqual(BALL_RADIUS - 1e-9);
  });
});

describe("stepBall — tunneling guard", () => {
  it("does not let a fast ball pass through a nearby cushion", () => {
    // 1mm from south cushion, hurled south at 100 m/s. Single naive step would jump 100mm.
    const start = { x: 1.0, y: BALL_RADIUS + 0.001 };
    const vel = { x: 0, y: -100 };
    const result = stepBall(start, vel, 0.1);
    expect(result.pos.y).toBeGreaterThanOrEqual(BALL_RADIUS - 1e-9);
    expect(result.pos.y).toBeLessThanOrEqual(TABLE_HEIGHT - BALL_RADIUS + 1e-9);
  });
});

describe("simulateShot — full-power shot stays inside the table", () => {
  it("no trajectory point at power=1.0 crosses any cushion line", () => {
    const scene: Scene = {
      cueBall: ball(2.0, 1.0),
      objectBall: ball(1.0, 0.5),
      selectedPocket: 0,
      targetPoint: POCKET_POSITIONS[0]!,
    };
    const result = simulateShot(scene, shot(1.0, 0));
    const lo = BALL_RADIUS - 1e-6;
    const hiX = TABLE_WIDTH - BALL_RADIUS + 1e-6;
    const hiY = TABLE_HEIGHT - BALL_RADIUS + 1e-6;
    for (const p of [...result.cueTraj, ...result.objectTraj]) {
      expect(p.x).toBeGreaterThanOrEqual(lo);
      expect(p.x).toBeLessThanOrEqual(hiX);
      expect(p.y).toBeGreaterThanOrEqual(lo);
      expect(p.y).toBeLessThanOrEqual(hiY);
    }
  });
});
