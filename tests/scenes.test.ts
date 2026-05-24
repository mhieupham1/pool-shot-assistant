import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BALL_RADIUS, POCKET_POSITIONS } from "../src/physics/constants";
import { computeGhostBall } from "../src/physics/ghost-ball";
import { selectBestBank } from "../src/physics/bank-shot";
import { simulateShot } from "../src/physics/trajectory";
import { solveDefaultShot } from "../src/solver/shot-solver";
import {
  solveInverseShot,
  UNREACHABLE_THRESHOLD_M,
} from "../src/solver/inverse-solver";
import type { Scene, Vec2 } from "../src/types";

type TestScene = {
  id: string;
  name: string;
  mode: "forward" | "inverse";
  cue: Vec2;
  object: Vec2;
  pocket: number;
  useBank?: boolean;
  target?: Vec2;
  expected: string;
};

function loadScenes(): TestScene[] {
  const path = resolve(__dirname, "../public/test-scenes.json");
  const raw = readFileSync(path, "utf-8");
  return (JSON.parse(raw) as { scenes: TestScene[] }).scenes;
}

function buildScene(spec: TestScene): Scene {
  const pocket = POCKET_POSITIONS[spec.pocket]!;
  return {
    cueBall: { pos: { ...spec.cue }, radius: BALL_RADIUS },
    objectBall: { pos: { ...spec.object }, radius: BALL_RADIUS },
    selectedPocket: spec.pocket,
    targetPoint: spec.target ? { ...spec.target } : { x: pocket.x, y: pocket.y },
  };
}

function withRAFShim<T>(fn: () => Promise<T>): Promise<T> {
  const g = globalThis as { requestAnimationFrame?: unknown };
  const orig = g.requestAnimationFrame;
  g.requestAnimationFrame = ((cb: FrameRequestCallback) => {
    setTimeout(() => cb(performance.now()), 0);
    return 0 as unknown as number;
  }) as typeof requestAnimationFrame;
  return fn().finally(() => {
    if (orig === undefined) delete g.requestAnimationFrame;
    else g.requestAnimationFrame = orig;
  });
}

const scenes = loadScenes();
const byId = (id: string): TestScene => {
  const s = scenes.find((sc) => sc.id === id);
  if (!s) throw new Error(`scene ${id} missing`);
  return s;
};

describe("test scenes — regression layer for Phase 8", () => {
  it("loads all 8 scenes from public/test-scenes.json", () => {
    expect(scenes).toHaveLength(8);
    expect(scenes.map((s) => s.id)).toEqual([
      "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8",
    ]);
  });

  it("S1 straight shot — object potted at default power, near-zero cut", () => {
    const spec = byId("S1");
    const scene = buildScene(spec);
    const pocket = POCKET_POSITIONS[spec.pocket]!;
    const gb = computeGhostBall(scene.cueBall.pos, scene.objectBall.pos, pocket, BALL_RADIUS);
    expect(gb.valid).toBe(true);
    expect(gb.cutAngle).toBeLessThan(0.05); // <3° — essentially straight
    const shot = solveDefaultShot(scene, spec.pocket);
    expect(shot).not.toBeNull();
    const sim = simulateShot(scene, shot!);
    expect(sim.potted).toBe(true);
  });

  it("S2 moderate cut — ghost valid, confidence not low", () => {
    const spec = byId("S2");
    const scene = buildScene(spec);
    const pocket = POCKET_POSITIONS[spec.pocket]!;
    const gb = computeGhostBall(scene.cueBall.pos, scene.objectBall.pos, pocket, BALL_RADIUS);
    expect(gb.valid).toBe(true);
    expect(gb.cutAngle).toBeGreaterThan(0.2); // >~12°
    expect(gb.cutAngle).toBeLessThan(Math.PI / 3); // <60°
    const shot = solveDefaultShot(scene, spec.pocket);
    expect(shot).not.toBeNull();
    expect(shot!.confidence).not.toBe("low");
  });

  it("S3 hard cut — confidence low, large cut angle", () => {
    const spec = byId("S3");
    const scene = buildScene(spec);
    const pocket = POCKET_POSITIONS[spec.pocket]!;
    const gb = computeGhostBall(scene.cueBall.pos, scene.objectBall.pos, pocket, BALL_RADIUS);
    expect(gb.valid).toBe(true);
    expect(gb.cutAngle).toBeGreaterThan(Math.PI / 3); // >60°
    const shot = solveDefaultShot(scene, spec.pocket);
    expect(shot).not.toBeNull();
    expect(shot!.confidence).toBe("low");
  });

  it("S4 object near far cushion — direct ghost outside, warning triggered", () => {
    const spec = byId("S4");
    const scene = buildScene(spec);
    const pocket = POCKET_POSITIONS[spec.pocket]!;
    const gb = computeGhostBall(scene.cueBall.pos, scene.objectBall.pos, pocket, BALL_RADIUS);
    expect(gb.valid).toBe(false);
    expect(solveDefaultShot(scene, spec.pocket)).toBeNull();
  });

  it("S5 bank shot — direct invalid, bank candidate found", () => {
    const spec = byId("S5");
    const scene = buildScene(spec);
    const pocket = POCKET_POSITIONS[spec.pocket]!;
    const gb = computeGhostBall(scene.cueBall.pos, scene.objectBall.pos, pocket, BALL_RADIUS);
    expect(gb.valid).toBe(false);
    const bank = selectBestBank(scene.cueBall.pos, scene.objectBall.pos, pocket, BALL_RADIUS);
    expect(bank).not.toBeNull();
    const shot = solveDefaultShot(scene, spec.pocket, true);
    expect(shot).not.toBeNull();
  });

  it("S6 angled draw — inverse solver returns negative spinTop (draw)", async () => {
    await withRAFShim(async () => {
      const spec = byId("S6");
      const scene = buildScene(spec);
      const { promise } = solveInverseShot(scene, spec.pocket, spec.target!, { chunkSize: 999 });
      const result = await promise;
      expect(result).not.toBeNull();
      if (!result) return;
      expect(result.shot.spinTop).toBeLessThan(-0.05);
    });
  }, 30_000);

  it("S7 angled follow — inverse solver returns positive spinTop (follow)", async () => {
    await withRAFShim(async () => {
      const spec = byId("S7");
      const scene = buildScene(spec);
      const { promise } = solveInverseShot(scene, spec.pocket, spec.target!, { chunkSize: 999 });
      const result = await promise;
      expect(result).not.toBeNull();
      if (!result) return;
      expect(result.shot.spinTop).toBeGreaterThan(0.05);
    });
  }, 30_000);

  it("S8 unreachable target — solver flags unreachable", async () => {
    await withRAFShim(async () => {
      const spec = byId("S8");
      const scene = buildScene(spec);
      const { promise } = solveInverseShot(scene, spec.pocket, spec.target!, { chunkSize: 999 });
      const result = await promise;
      expect(result).not.toBeNull();
      if (!result) return;
      expect(result.unreachable).toBe(true);
      expect(result.distanceM).toBeGreaterThan(UNREACHABLE_THRESHOLD_M);
    });
  }, 30_000);
});
