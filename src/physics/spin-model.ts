// Spin heuristics adapted from Dr. Dave Alciatore (PoolDr.org / billiards.colostate.edu):
// - Stun/draw/follow basics: https://billiards.colostate.edu/faq/cb-control/
// - 30°/90° rules (cut angle vs cue deflection): https://billiards.colostate.edu/faq/cb-control/90-rule/
// - Spin transfer estimates: https://billiards.colostate.edu/faq/english/spin-transfer/
//
// v1 simplification: 1D spin only (top / bottom). Left/right english deferred to v2 —
// `spinSide` is intentionally absent from the signature. Throw and masse are ignored.
import type { Vec2 } from "../types";
import { K_DRAW, K_FOLLOW, MAX_VELOCITY } from "./constants";
import { add, dot, length, normalize, scale, sub } from "./geometry";

// Post-collision cue-ball velocity given the geometry of the impact and the spin parameter.
// `spinTop` ∈ [-1, +1] where -1 = full draw (back spin), 0 = stun, +1 = full follow (top spin).
export function computeCueVelocityAfterCollision(
  C: Vec2,
  ghost: Vec2,
  O: Vec2,
  P: Vec2,
  power: number,
  spinTop: number,
  cutAngle: number,
): Vec2 {
  const cueDir = normalize(sub(ghost, C));
  const opDir = normalize(sub(P, O));

  // Stun direction: tangent line, perpendicular to OP, on the same side as the cue's incoming
  // momentum (Dr. Dave 90° rule — https://billiards.colostate.edu/faq/cb-control/90-rule/).
  // Take cueDir minus its projection onto opDir; what's left is the tangent component.
  const tangent = sub(cueDir, scale(opDir, dot(cueDir, opDir)));
  const stunDir =
    length(tangent) < 1e-9 ? { x: 0, y: 0 } : normalize(tangent);

  // Draw: cue reverses along its travel direction (Dr. Dave draw shot basics).
  const backDir = scale(cueDir, -1);
  // Follow: cue continues forward (Dr. Dave 30° rule — at thin cuts, deflection narrows).
  const forwardDir = cueDir;

  const sClamped = Math.max(-1, Math.min(1, spinTop));
  const wStun = 1 - Math.abs(sClamped);
  const wDraw = Math.max(0, -sClamped);
  const wFollow = Math.max(0, sClamped);

  const blended = add(
    add(scale(stunDir, wStun), scale(backDir, wDraw)),
    scale(forwardDir, wFollow),
  );
  const dir = length(blended) < 1e-9 ? cueDir : normalize(blended);

  // Magnitude blend. Each component contributes its own velocity heuristic; we pick the dominant
  // one by spin weight so the post-collision speed degrades smoothly between regimes.
  // - stun: (1 - cos θ) → 0 at straight hits (cue stops), max at full cuts (cue carries tangent energy)
  //   Dr. Dave 90° rule: https://billiards.colostate.edu/faq/cb-control/90-rule/
  // - draw: cos θ · K_DRAW → straight draw retains ~K_DRAW of cue speed reversing back
  //   https://billiards.colostate.edu/faq/cb-control/
  // - follow: (1 - sin θ) · K_FOLLOW → narrows on thin cuts per the 30° rule
  //   https://billiards.colostate.edu/faq/cb-control/30-rule/
  const stunFactor = 1 - Math.cos(cutAngle);
  const drawFactor = Math.cos(cutAngle) * K_DRAW;
  const followFactor = (1 - Math.sin(cutAngle)) * K_FOLLOW;
  const factor =
    wStun * stunFactor + wDraw * drawFactor + wFollow * followFactor;

  const speed = Math.max(0, power) * MAX_VELOCITY * factor;
  return scale(dir, speed);
}
