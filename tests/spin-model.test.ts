import { describe, expect, it } from "vitest";
import { BALL_RADIUS, K_DRAW, K_FOLLOW, MAX_VELOCITY } from "../src/physics/constants";
import { length, normalize, sub } from "../src/physics/geometry";
import { computeGhostBall } from "../src/physics/ghost-ball";
import { computeCueVelocityAfterCollision } from "../src/physics/spin-model";

const r = BALL_RADIUS;

function setupStraight(): {
  C: { x: number; y: number };
  O: { x: number; y: number };
  P: { x: number; y: number };
  ghost: { x: number; y: number };
  cutAngle: number;
} {
  const C = { x: 1.0, y: 1.0 };
  const O = { x: 0.5, y: 0.5 };
  const P = { x: 0.0, y: 0.0 };
  const gb = computeGhostBall(C, O, P, r);
  return { C, O, P, ghost: gb.ghost, cutAngle: gb.cutAngle };
}

describe("computeCueVelocityAfterCollision — direction", () => {
  it("straight-on stun (spinTop=0) → near-zero velocity (cue stops)", () => {
    const { C, O, P, ghost, cutAngle } = setupStraight();
    const v = computeCueVelocityAfterCollision(C, ghost, O, P, 1, 0, cutAngle);
    expect(length(v)).toBeLessThan(1e-6);
  });

  it("straight-on draw (spinTop=-1) → cue reverses along its travel direction", () => {
    const { C, O, P, ghost, cutAngle } = setupStraight();
    const v = computeCueVelocityAfterCollision(C, ghost, O, P, 1, -1, cutAngle);
    const back = normalize({ x: C.x - ghost.x, y: C.y - ghost.y });
    const vDir = normalize(v);
    expect(vDir.x).toBeCloseTo(back.x, 4);
    expect(vDir.y).toBeCloseTo(back.y, 4);
    expect(length(v)).toBeCloseTo(MAX_VELOCITY * K_DRAW, 4);
  });

  it("straight-on follow (spinTop=+1) → cue continues forward", () => {
    const { C, O, P, ghost, cutAngle } = setupStraight();
    const v = computeCueVelocityAfterCollision(C, ghost, O, P, 1, 1, cutAngle);
    const fwd = normalize({ x: ghost.x - C.x, y: ghost.y - C.y });
    const vDir = normalize(v);
    expect(vDir.x).toBeCloseTo(fwd.x, 4);
    expect(vDir.y).toBeCloseTo(fwd.y, 4);
    expect(length(v)).toBeCloseTo(MAX_VELOCITY * K_FOLLOW, 4);
  });

  it("cut-shot stun → cue deflects perpendicular to OP (Dr. Dave 90° rule)", () => {
    // 30° cut, OP horizontal east.
    const O = { x: 1.0, y: 0.6 };
    const P = { x: 2.0, y: 0.6 };
    const angle = (30 * Math.PI) / 180;
    const dist = 0.5;
    const C = {
      x: O.x - 2 * r - dist * Math.cos(angle),
      y: O.y + dist * Math.sin(angle),
    };
    const gb = computeGhostBall(C, O, P, r);
    expect(gb.valid).toBe(true);

    const v = computeCueVelocityAfterCollision(
      C,
      gb.ghost,
      O,
      P,
      1,
      0,
      gb.cutAngle,
    );
    const opDir = normalize(sub(P, O));
    // perpendicular = v · opDir ≈ 0
    expect(Math.abs(v.x * opDir.x + v.y * opDir.y)).toBeLessThan(1e-6);
    // nonzero magnitude (stun at 30° cut gives partial deflection)
    expect(length(v)).toBeGreaterThan(0);
  });
});

describe("computeCueVelocityAfterCollision — blend weights", () => {
  it("spinTop ∈ (0, 1) is a convex mix of stun and follow", () => {
    const { C, O, P, ghost, cutAngle } = setupStraight();
    const half = computeCueVelocityAfterCollision(C, ghost, O, P, 1, 0.5, cutAngle);
    const full = computeCueVelocityAfterCollision(C, ghost, O, P, 1, 1.0, cutAngle);
    // At straight-on, stun contributes zero velocity, so a half blend is exactly half the follow speed.
    expect(length(half)).toBeCloseTo(0.5 * length(full), 4);
  });

  it("spinTop ∈ (-1, 0) is a convex mix of stun and draw", () => {
    const { C, O, P, ghost, cutAngle } = setupStraight();
    const halfDraw = computeCueVelocityAfterCollision(C, ghost, O, P, 1, -0.5, cutAngle);
    const fullDraw = computeCueVelocityAfterCollision(C, ghost, O, P, 1, -1.0, cutAngle);
    expect(length(halfDraw)).toBeCloseTo(0.5 * length(fullDraw), 4);
  });

  it("power=0 produces zero velocity for any spin setting", () => {
    const { C, O, P, ghost, cutAngle } = setupStraight();
    for (const s of [-1, -0.3, 0, 0.4, 1]) {
      const v = computeCueVelocityAfterCollision(C, ghost, O, P, 0, s, cutAngle);
      expect(length(v)).toBeLessThan(1e-9);
    }
  });
});
