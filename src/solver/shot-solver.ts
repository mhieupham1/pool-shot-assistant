import { POCKET_POSITIONS } from "../physics/constants";
import { selectBestBank, type BankCandidate } from "../physics/bank-shot";
import { computeConfidence } from "../physics/confidence";
import { computeGhostBall } from "../physics/ghost-ball";
import { sub } from "../physics/geometry";
import type { Scene, Shot } from "../types";

export const DEFAULT_POWER = 0.6;
export const DEFAULT_SPIN_TOP = 0;

function shotFromGhostDir(
  C: { x: number; y: number },
  ghost: { x: number; y: number },
  cutAngle: number,
  useBank: boolean,
): Shot {
  const dir = sub(ghost, C);
  const { level } = computeConfidence(cutAngle, DEFAULT_SPIN_TOP, useBank);
  return {
    angle: Math.atan2(dir.y, dir.x),
    power: DEFAULT_POWER,
    spinTop: DEFAULT_SPIN_TOP,
    confidence: level,
  };
}

// Forward facade: given a scene + chosen pocket, return a default Shot the user can tune.
// Returns null when the geometry is invalid (no clear line to the pocket).
// When `useBank` is true, returns a 1-cushion bank shot or null if none exists.
export function solveDefaultShot(
  scene: Scene,
  pocketIdx: number,
  useBank = false,
): Shot | null {
  const pocket = POCKET_POSITIONS[pocketIdx];
  if (!pocket) return null;

  if (useBank) {
    const bank = selectBestBank(scene.cueBall.pos, scene.objectBall.pos, pocket, scene.cueBall.radius);
    if (!bank) return null;
    return shotFromGhostDir(scene.cueBall.pos, bank.ghost, bank.cutAngle, true);
  }

  const gb = computeGhostBall(
    scene.cueBall.pos,
    scene.objectBall.pos,
    pocket,
    scene.cueBall.radius,
  );
  if (!gb.valid) return null;
  return shotFromGhostDir(scene.cueBall.pos, gb.ghost, gb.cutAngle, false);
}

// Returns the best 1-cushion bank candidate for the chosen pocket, or null when
// no geometrically valid bank exists. Used by the UI layer to render the
// cushion-contact marker alongside the simulated trajectory.
export function solveBankCandidate(
  scene: Scene,
  pocketIdx: number,
): BankCandidate | null {
  const pocket = POCKET_POSITIONS[pocketIdx];
  if (!pocket) return null;
  return selectBestBank(scene.cueBall.pos, scene.objectBall.pos, pocket, scene.cueBall.radius);
}
