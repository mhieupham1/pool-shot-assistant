import { describe, expect, it, vi } from "vitest";
import { BALL_RADIUS, POCKET_POSITIONS } from "../src/physics/constants";
import {
  POWER_MAX,
  POWER_MIN,
  SPIN_MAX,
  SPIN_MIN,
  computeReachableEndpoints,
  solveInverseShot,
} from "../src/solver/inverse-solver";
import type { Scene } from "../src/types";

function makeScene(): Scene {
  return {
    cueBall: { pos: { x: 0.6, y: 0.6 }, radius: BALL_RADIUS },
    objectBall: { pos: { x: 1.5, y: 0.7 }, radius: BALL_RADIUS },
    selectedPocket: 5,
    targetPoint: { x: POCKET_POSITIONS[5]!.x, y: POCKET_POSITIONS[5]!.y },
  };
}

function withRAFShim<T>(fn: () => Promise<T>): Promise<T> {
  const orig = (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
  (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = ((cb: FrameRequestCallback) => {
    setTimeout(() => cb(performance.now()), 0);
    return 0 as unknown as number;
  }) as typeof requestAnimationFrame;
  return fn().finally(() => {
    if (orig === undefined) {
      delete (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame;
    } else {
      (globalThis as { requestAnimationFrame?: unknown }).requestAnimationFrame = orig;
    }
  });
}

describe("solveInverseShot", () => {
  it("returns a shot whose params lie within domain bounds", async () => {
    await withRAFShim(async () => {
      const scene = makeScene();
      const E = { x: 1.2, y: 0.5 };
      const { promise } = solveInverseShot(scene, 5, E, { chunkSize: 999 });
      const result = await promise;
      expect(result).not.toBeNull();
      if (!result) return;
      expect(result.shot.power).toBeGreaterThanOrEqual(POWER_MIN - 1e-9);
      expect(result.shot.power).toBeLessThanOrEqual(POWER_MAX + 1e-9);
      expect(result.shot.spinTop).toBeGreaterThanOrEqual(SPIN_MIN - 1e-9);
      expect(result.shot.spinTop).toBeLessThanOrEqual(SPIN_MAX + 1e-9);
      // 400 coarse endpoints retained for reachability reuse.
      expect(result.gridEndpoints.length).toBe(20 * 20);
    });
  });

  it("returns null when ghost-ball geometry is invalid", async () => {
    const scene = makeScene();
    // O sitting on top of the pocket → OP length 0 → ghost-ball flagged invalid.
    scene.objectBall.pos = { x: POCKET_POSITIONS[5]!.x, y: POCKET_POSITIONS[5]!.y };
    const { promise } = solveInverseShot(scene, 5, { x: 1.0, y: 0.5 }, { chunkSize: 999 });
    const result = await promise;
    expect(result).toBeNull();
  });

  it("cancel() short-circuits an in-flight solve", async () => {
    await withRAFShim(async () => {
      const scene = makeScene();
      const onProgress = vi.fn();
      const handle = solveInverseShot(scene, 5, { x: 1.0, y: 0.5 }, { chunkSize: 5, onProgress });
      handle.cancel();
      const result = await handle.promise;
      expect(result).toBeNull();
    });
  });
});

describe("computeReachableEndpoints", () => {
  it("produces 400 endpoints inside the table region", async () => {
    await withRAFShim(async () => {
      const scene = makeScene();
      const { promise } = computeReachableEndpoints(scene, 5, { chunkSize: 999 });
      const endpoints = await promise;
      expect(endpoints).not.toBeNull();
      if (!endpoints) return;
      expect(endpoints.length).toBe(20 * 20);
      for (const p of endpoints) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
      }
    });
  });
});
