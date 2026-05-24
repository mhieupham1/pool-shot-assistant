import { POCKET_POSITIONS } from "../physics/constants";
import { selectBestBank } from "../physics/bank-shot";
import { computeConfidence } from "../physics/confidence";
import { computeGhostBall } from "../physics/ghost-ball";
import { distance, sub } from "../physics/geometry";
import { simulateShot } from "../physics/trajectory";
import type { Scene, Shot, Vec2 } from "../types";

export const POWER_MIN = 0.05;
export const POWER_MAX = 1.0;
export const SPIN_MIN = -1.0;
export const SPIN_MAX = 1.0;
export const COARSE_STEPS = 20;
export const REFINE_STEPS = 8;
export const UNREACHABLE_THRESHOLD_M = 0.3;
const TIE_BREAK_TOLERANCE_M = 0.05;
const DEFAULT_CHUNK_SIZE = 50;

export type InverseSolveResult = {
  shot: Shot;
  actualEndpoint: Vec2;
  distanceM: number;
  gridEndpoints: Vec2[];
  unreachable: boolean;
};

export type SolveHandle<T> = {
  cancel: () => void;
  promise: Promise<T | null>;
};

type Sample = { power: number; spinTop: number; endpoint: Vec2; distM: number };

function tieBreakBetter(a: Sample, b: Sample): Sample {
  if (Math.abs(a.distM - b.distM) > TIE_BREAK_TOLERANCE_M) {
    return a.distM <= b.distM ? a : b;
  }
  const absA = Math.abs(a.spinTop);
  const absB = Math.abs(b.spinTop);
  if (Math.abs(absA - absB) > 1e-6) return absA < absB ? a : b;
  if (Math.abs(a.power - b.power) > 1e-6) return a.power < b.power ? a : b;
  return a.distM <= b.distM ? a : b;
}

// Cheap stand-in shot for trajectory iteration during grid search — confidence
// is irrelevant here (simulateShot ignores it). The winning shot is rebuilt with
// real confidence by makeShot() once the search completes.
function simShot(angle: number, power: number, spinTop: number): Shot {
  return { angle, power, spinTop, confidence: "medium" };
}

function makeShot(
  angle: number,
  power: number,
  spinTop: number,
  cutAngle: number,
  useBank: boolean,
): Shot {
  const { level } = computeConfidence(cutAngle, spinTop, useBank);
  return { angle, power, spinTop, confidence: level };
}

function endpointOf(scene: Scene, shot: Shot): Vec2 {
  const result = simulateShot(scene, shot);
  const last = result.cueTraj[result.cueTraj.length - 1];
  return last ? { x: last.x, y: last.y } : { x: scene.cueBall.pos.x, y: scene.cueBall.pos.y };
}

// simulateShot reads scene.targetPoint to construct the cut. The solver iterates
// (power, spinTop) for a fixed pocket aim, so we must guarantee the scene has
// the aim point set — callers may pass a scene whose targetPoint is null
// (e.g. reachability precompute) or pointing at a click target.
// For bank shots, the aim target is the virtual (mirrored) pocket so that the
// object ball naturally banks off the cushion via stepBall's reflection.
function sceneAimedAtPocket(
  scene: Scene,
  pocketIdx: number,
  useBank: boolean,
): Scene {
  const pocket = POCKET_POSITIONS[pocketIdx];
  if (!pocket) return scene;
  let aim: Vec2 = { x: pocket.x, y: pocket.y };
  if (useBank) {
    const bank = selectBestBank(scene.cueBall.pos, scene.objectBall.pos, pocket, scene.cueBall.radius);
    if (!bank) return scene;
    aim = { x: bank.virtualPocket.x, y: bank.virtualPocket.y };
  }
  return {
    ...scene,
    targetPoint: aim,
  };
}

function nextFrame(): Promise<void> {
  if (typeof requestAnimationFrame === "function") {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

type SearchPlan = {
  powers: number[];
  spins: number[];
  E: Vec2 | null;
  angle: number;
};

async function runSearch(
  scene: Scene,
  plan: SearchPlan,
  isCancelled: () => boolean,
  chunkSize: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{ samples: Sample[]; best: Sample | null } | null> {
  const samples: Sample[] = [];
  let best: Sample | null = null;
  const total = plan.powers.length * plan.spins.length;
  let processed = 0;
  let sinceYield = 0;

  for (const power of plan.powers) {
    for (const spinTop of plan.spins) {
      if (isCancelled()) return null;
      const shot = simShot(plan.angle, power, spinTop);
      const endpoint = endpointOf(scene, shot);
      const distM = plan.E ? distance(endpoint, plan.E) : 0;
      const sample: Sample = { power, spinTop, endpoint, distM };
      samples.push(sample);
      if (plan.E) {
        best = best === null ? sample : tieBreakBetter(best, sample);
      }
      processed++;
      sinceYield++;
      if (sinceYield >= chunkSize) {
        sinceYield = 0;
        onProgress?.(processed, total);
        await nextFrame();
        if (isCancelled()) return null;
      }
    }
  }
  onProgress?.(processed, total);
  return { samples, best };
}

function ghostAngleFor(
  scene: Scene,
  pocketIdx: number,
  useBank: boolean,
): { angle: number; cutAngle: number } | null {
  const pocket = POCKET_POSITIONS[pocketIdx];
  if (!pocket) return null;
  if (useBank) {
    const bank = selectBestBank(scene.cueBall.pos, scene.objectBall.pos, pocket, scene.cueBall.radius);
    if (!bank) return null;
    const cueToGhost = sub(bank.ghost, scene.cueBall.pos);
    return {
      angle: Math.atan2(cueToGhost.y, cueToGhost.x),
      cutAngle: bank.cutAngle,
    };
  }
  const gb = computeGhostBall(
    scene.cueBall.pos,
    scene.objectBall.pos,
    pocket,
    scene.cueBall.radius,
  );
  if (!gb.valid) return null;
  const cueToGhost = sub(gb.ghost, scene.cueBall.pos);
  return {
    angle: Math.atan2(cueToGhost.y, cueToGhost.x),
    cutAngle: gb.cutAngle,
  };
}

function buildLinspace(min: number, max: number, steps: number): number[] {
  if (steps <= 1) return [(min + max) / 2];
  const out: number[] = [];
  const span = max - min;
  for (let i = 0; i < steps; i++) {
    out.push(min + (span * i) / (steps - 1));
  }
  return out;
}

function buildCoarseAxes(): { powers: number[]; spins: number[] } {
  return {
    powers: buildLinspace(POWER_MIN, POWER_MAX, COARSE_STEPS),
    spins: buildLinspace(SPIN_MIN, SPIN_MAX, COARSE_STEPS),
  };
}

function buildRefineAxes(
  bestPower: number,
  bestSpin: number,
): { powers: number[]; spins: number[] } {
  const coarsePowerStep = (POWER_MAX - POWER_MIN) / (COARSE_STEPS - 1);
  const coarseSpinStep = (SPIN_MAX - SPIN_MIN) / (COARSE_STEPS - 1);
  const powerHalfSpan = coarsePowerStep;
  const spinHalfSpan = coarseSpinStep;

  const pMin = Math.max(POWER_MIN, bestPower - powerHalfSpan);
  const pMax = Math.min(POWER_MAX, bestPower + powerHalfSpan);
  const sMin = Math.max(SPIN_MIN, bestSpin - spinHalfSpan);
  const sMax = Math.min(SPIN_MAX, bestSpin + spinHalfSpan);

  return {
    powers: buildLinspace(pMin, pMax, REFINE_STEPS),
    spins: buildLinspace(sMin, sMax, REFINE_STEPS),
  };
}

export type SolveProgress = {
  phase: "coarse" | "refine";
  done: number;
  total: number;
};

export type SolveOptions = {
  chunkSize?: number;
  onProgress?: (p: SolveProgress) => void;
  useBank?: boolean;
};

function makeHandle<T>(runner: (isCancelled: () => boolean) => Promise<T | null>): SolveHandle<T> {
  let cancelled = false;
  const promise = runner(() => cancelled);
  return {
    cancel: () => {
      cancelled = true;
    },
    promise,
  };
}

// Runs only the 20×20 coarse grid. Used to precompute the reachable zone whenever
// scene/pocket changes in inverse mode, without requiring a target point.
export function computeReachableEndpoints(
  scene: Scene,
  pocketIdx: number,
  opts: SolveOptions = {},
): SolveHandle<Vec2[]> {
  const chunkSize = opts.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const ghostInfo = ghostAngleFor(scene, pocketIdx, opts.useBank ?? false);
  if (ghostInfo === null) {
    return { cancel: () => {}, promise: Promise.resolve(null) };
  }
  const { angle } = ghostInfo;
  const { powers, spins } = buildCoarseAxes();
  const aimedScene = sceneAimedAtPocket(scene, pocketIdx, opts.useBank ?? false);
  return makeHandle(async (isCancelled) => {
    const res = await runSearch(
      aimedScene,
      { powers, spins, E: null, angle },
      isCancelled,
      chunkSize,
      (done, total) => opts.onProgress?.({ phase: "coarse", done, total }),
    );
    if (!res) return null;
    return res.samples.map((s) => s.endpoint);
  });
}

// Full inverse solve: coarse 20×20 → refine 8×8 around the winner.
// Both phases chunked via requestAnimationFrame so the main thread never blocks for long.
export function solveInverseShot(
  scene: Scene,
  pocketIdx: number,
  E: Vec2,
  opts: SolveOptions = {},
): SolveHandle<InverseSolveResult> {
  const chunkSize = opts.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const useBank = opts.useBank ?? false;
  const ghostInfo = ghostAngleFor(scene, pocketIdx, useBank);
  if (ghostInfo === null) {
    return { cancel: () => {}, promise: Promise.resolve(null) };
  }
  const { angle, cutAngle } = ghostInfo;
  return makeHandle(async (isCancelled) => {
    const aimedScene = sceneAimedAtPocket(scene, pocketIdx, useBank);
    const coarseAxes = buildCoarseAxes();
    const coarseRes = await runSearch(
      aimedScene,
      { powers: coarseAxes.powers, spins: coarseAxes.spins, E, angle },
      isCancelled,
      chunkSize,
      (done, total) => opts.onProgress?.({ phase: "coarse", done, total }),
    );
    if (!coarseRes || !coarseRes.best) return null;

    const refineAxes = buildRefineAxes(coarseRes.best.power, coarseRes.best.spinTop);
    const refineRes = await runSearch(
      aimedScene,
      { powers: refineAxes.powers, spins: refineAxes.spins, E, angle },
      isCancelled,
      chunkSize,
      (done, total) => opts.onProgress?.({ phase: "refine", done, total }),
    );
    if (!refineRes) return null;

    const candidate = refineRes.best
      ? tieBreakBetter(coarseRes.best, refineRes.best)
      : coarseRes.best;

    const shot = makeShot(angle, candidate.power, candidate.spinTop, cutAngle, useBank);
    const gridEndpoints = coarseRes.samples.map((s) => s.endpoint);
    return {
      shot,
      actualEndpoint: { x: candidate.endpoint.x, y: candidate.endpoint.y },
      distanceM: candidate.distM,
      gridEndpoints,
      unreachable: candidate.distM > UNREACHABLE_THRESHOLD_M,
    };
  });
}
