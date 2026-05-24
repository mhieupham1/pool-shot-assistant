import { describe, expect, it } from "vitest";
import { BALL_RADIUS } from "../src/physics/constants";
import { computeGhostBall } from "../src/physics/ghost-ball";

const r = BALL_RADIUS;

describe("computeGhostBall", () => {
  it("straight-on shot has cutAngle ≈ 0 and ghost on the C-O-P line", () => {
    const C = { x: 1.0, y: 1.0 };
    const O = { x: 0.5, y: 0.5 };
    const P = { x: 0.0, y: 0.0 };

    const gb = computeGhostBall(C, O, P, r);
    expect(gb.valid).toBe(true);
    expect(gb.cutAngle).toBeCloseTo(0, 3);
    // Ghost sits one diameter behind O (toward cue, away from pocket).
    expect(gb.ghost.x).toBeCloseTo(O.x + (2 * r) / Math.SQRT2, 4);
    expect(gb.ghost.y).toBeCloseTo(O.y + (2 * r) / Math.SQRT2, 4);
  });

  it("offsets the aim point opposite to the pocket direction (30° cut)", () => {
    // Pocket due east of object; cue to the south-east. Cut ≈ 30°.
    const O = { x: 1.0, y: 0.6 };
    const P = { x: 2.0, y: 0.6 };
    // C placed so cueDir → ghost makes 30° with OP.
    const angle = (30 * Math.PI) / 180;
    const dist = 0.5;
    const C = {
      x: O.x - 2 * r - dist * Math.cos(angle),
      y: O.y + dist * Math.sin(angle),
    };

    const gb = computeGhostBall(C, O, P, r);
    expect(gb.valid).toBe(true);
    expect(gb.cutAngle).toBeCloseTo(angle, 2);
    // Ghost is behind O along -OP_dir → ghost.x = O.x - 2r, ghost.y = O.y.
    expect(gb.ghost.x).toBeCloseTo(O.x - 2 * r, 5);
    expect(gb.ghost.y).toBeCloseTo(O.y, 5);
    // Aim point is the surface contact, one radius behind O.
    expect(gb.aimPoint.x).toBeCloseTo(O.x - r, 5);
  });

  it("flags ghost outside the table as invalid", () => {
    // Object on the rail, pocket pulling cue past the cushion.
    const O = { x: r + 0.01, y: 0.6 };
    const P = { x: 2.0, y: 0.6 };
    const C = { x: 0.5, y: 0.6 };

    const gb = computeGhostBall(C, O, P, r);
    expect(gb.valid).toBe(false);
  });

  it("flags shots where the cue would travel through the object as invalid", () => {
    // Cue stands on the pocket side of the object — to reach the ghost it must pass through O.
    const O = { x: 1.0, y: 0.6 };
    const P = { x: 2.0, y: 0.6 };
    const C = { x: 1.5, y: 0.6 };

    const gb = computeGhostBall(C, O, P, r);
    expect(gb.valid).toBe(false);
  });
});
