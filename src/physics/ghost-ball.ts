import type { Vec2 } from "../types";
import { TABLE_HEIGHT, TABLE_WIDTH } from "./constants";
import {
  add,
  angleBetween,
  distance,
  dot,
  length,
  normalize,
  scale,
  sub,
} from "./geometry";

export type GhostBall = {
  // Cue-ball center at the moment of contact with the object ball.
  ghost: Vec2;
  // Contact point on the object ball surface (the spot the cue should "aim at").
  aimPoint: Vec2;
  // Angle between the cue-to-ghost line and the object-to-pocket line (radians, 0..π/2).
  cutAngle: number;
  // false if ghost is outside playable area or line C→ghost passes through the object ball.
  valid: boolean;
};

// Returns the ghost-ball geometry for pocketing object ball O into target P using cue ball at C.
// `r` is the ball radius (cue and object treated as equal).
export function computeGhostBall(C: Vec2, O: Vec2, P: Vec2, r: number): GhostBall {
  const op = sub(P, O);
  if (length(op) < 1e-9) {
    return {
      ghost: { x: O.x, y: O.y },
      aimPoint: { x: O.x, y: O.y },
      cutAngle: 0,
      valid: false,
    };
  }
  const opDir = normalize(op);

  // Ghost: cue-ball center at impact sits one diameter back from O along OP.
  const ghost = sub(O, scale(opDir, 2 * r));
  // Aim point: contact point on the object ball surface (one radius from O along OP, toward cue).
  const aimPoint = sub(O, scale(opDir, r));

  const cgDir = sub(ghost, C);
  const cutAngle = Math.abs(angleBetween(cgDir, opDir));

  const valid =
    isInsidePlayingArea(ghost, r) && !pathBlockedByObject(C, ghost, O, r);

  return { ghost, aimPoint, cutAngle, valid };
}

export type BallCoverage = {
  fraction: number;
  percent: number;
  label: "Bi nguyên" | "Bi 3/4" | "Bi nửa" | "Bi 1/4" | "Bi mỏng";
};

export function computeBallCoverage(cutAngle: number): BallCoverage {
  const fraction = Math.max(0, Math.min(1, 1 - Math.sin(cutAngle)));
  const percent = Math.round(fraction * 100);
  const label: BallCoverage["label"] =
    fraction >= 0.95
      ? "Bi nguyên"
      : fraction >= 0.65
        ? "Bi 3/4"
        : fraction >= 0.35
          ? "Bi nửa"
          : fraction >= 0.1
            ? "Bi 1/4"
            : "Bi mỏng";
  return { fraction, percent, label };
}

function isInsidePlayingArea(p: Vec2, r: number): boolean {
  return (
    p.x >= r && p.x <= TABLE_WIDTH - r && p.y >= r && p.y <= TABLE_HEIGHT - r
  );
}

// Does the cue's straight path C → ghost intersect the object ball at any point other than
// the final tangent contact? If yes, the shot can't be made without going through O.
function pathBlockedByObject(C: Vec2, ghost: Vec2, O: Vec2, r: number): boolean {
  const d = sub(ghost, C);
  const lenSq = dot(d, d);
  if (lenSq < 1e-12) return false;
  // Closest approach of segment C→ghost to O.
  const t = Math.max(0, Math.min(1, dot(sub(O, C), d) / lenSq));
  const closest = add(C, scale(d, t));
  const minDist = distance(closest, O);
  // Ghost sits at distance 2r from O. The cue body (radius r) clears O as long as the
  // center stays > 2r away everywhere along the path except the very end.
  return minDist < 2 * r - 1e-6 && t < 1 - 1e-6;
}
