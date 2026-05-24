import type { Scene, Shot, Vec2 } from "../types";
import {
  BALL_RADIUS,
  CUSHION_RESTITUTION,
  DT,
  FRICTION_K_ROLL,
  MAX_SIM_TIME,
  MAX_VELOCITY,
  POCKET_CAPTURE_RADIUS,
  POCKET_POSITIONS,
  SAMPLE_INTERVAL,
  STOP_VELOCITY,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from "./constants";
import { distance, length, normalize, scale, sub } from "./geometry";
import { computeGhostBall } from "./ghost-ball";
import { computeCueVelocityAfterCollision } from "./spin-model";

export type SimulateResult = {
  cueTraj: Vec2[];
  objectTraj: Vec2[];
  potted: boolean;
};

// Deterministic forward simulation. Three phases, internally:
//   A. Cue ball glides from its start to the ghost-ball position (no friction; short distance).
//   B. At contact, object ball gets velocity along OP; cue ball gets velocity from spin model.
//   C. Time-step both balls with cushion bounces, friction, and pocket capture.
export function simulateShot(scene: Scene, shot: Shot): SimulateResult {
  const C = scene.cueBall.pos;
  const O = scene.objectBall.pos;
  const P = scene.targetPoint;
  const r = scene.cueBall.radius;

  if (!P) {
    return { cueTraj: [clone(C)], objectTraj: [clone(O)], potted: false };
  }

  const gb = computeGhostBall(C, O, P, r);
  if (!gb.valid) {
    return { cueTraj: [clone(C)], objectTraj: [clone(O)], potted: false };
  }

  const cueTraj: Vec2[] = [];
  const objTraj: Vec2[] = [];

  // Phase A — sample the linear path C → ghost while the object ball sits still.
  const segPath = sub(gb.ghost, C);
  const segLen = length(segPath);
  const initialSpeed = Math.max(0, shot.power) * MAX_VELOCITY;
  const segDuration = initialSpeed > 1e-9 ? segLen / initialSpeed : 0;
  const segSamples = Math.max(1, Math.ceil(segDuration / SAMPLE_INTERVAL));
  for (let i = 0; i <= segSamples; i++) {
    const t = i / segSamples;
    cueTraj.push({ x: C.x + segPath.x * t, y: C.y + segPath.y * t });
    objTraj.push(clone(O));
  }

  // Phase B — collision. Object speed is the OP-aligned component of the cue's incoming velocity.
  const opDir = normalize(sub(P, O));
  const objSpeed = initialSpeed * Math.cos(gb.cutAngle);
  let objVel = scale(opDir, objSpeed);
  let cueVel = computeCueVelocityAfterCollision(
    C,
    gb.ghost,
    O,
    P,
    shot.power,
    shot.spinTop,
    gb.cutAngle,
  );
  let cuePos: Vec2 = clone(gb.ghost);
  let objPos: Vec2 = clone(O);

  // Phase C — integrate.
  let cuePotted = false;
  let objPotted = false;
  let sampleAccum = 0;

  for (let elapsed = 0; elapsed < MAX_SIM_TIME; elapsed += DT) {
    const cueStopped = cuePotted || length(cueVel) < STOP_VELOCITY;
    const objStopped = objPotted || length(objVel) < STOP_VELOCITY;
    if (cueStopped && objStopped) break;

    if (!cuePotted) {
      const step = stepBall(cuePos, cueVel, DT);
      cuePos = step.pos;
      cueVel = step.vel;
      if (checkPocketCapture(cuePos)) {
        cuePotted = true;
        cueVel = { x: 0, y: 0 };
      }
    }

    if (!objPotted) {
      const step = stepBall(objPos, objVel, DT);
      objPos = step.pos;
      objVel = step.vel;
      if (checkPocketCapture(objPos)) {
        objPotted = true;
        objVel = { x: 0, y: 0 };
      }
    }

    sampleAccum += DT;
    if (sampleAccum + 1e-9 >= SAMPLE_INTERVAL) {
      cueTraj.push(clone(cuePos));
      objTraj.push(clone(objPos));
      sampleAccum = 0;
    }
  }

  // Ensure the final resting position is recorded.
  cueTraj.push(clone(cuePos));
  objTraj.push(clone(objPos));

  return { cueTraj, objectTraj: objTraj, potted: objPotted };
}

// Advance one ball by `dt`, subdividing if a single jump would exceed half a ball radius.
// Returns the new (position, velocity) after cushion bounces and rolling friction.
export function stepBall(
  pos: Vec2,
  vel: Vec2,
  dt: number,
): { pos: Vec2; vel: Vec2 } {
  let remaining = dt;
  let p: Vec2 = clone(pos);
  let v: Vec2 = clone(vel);

  while (remaining > 1e-9) {
    const speed = length(v);
    if (speed < 1e-9) return { pos: p, vel: { x: 0, y: 0 } };

    // Tunneling guard: no single sub-step covers more than half a ball radius.
    const maxStep = BALL_RADIUS / 2 / speed;
    const dtSub = Math.min(remaining, maxStep);

    let nx = p.x + v.x * dtSub;
    let ny = p.y + v.y * dtSub;
    let nvx = v.x;
    let nvy = v.y;

    const minX = BALL_RADIUS;
    const maxX = TABLE_WIDTH - BALL_RADIUS;
    const minY = BALL_RADIUS;
    const maxY = TABLE_HEIGHT - BALL_RADIUS;

    if (nx < minX) {
      nx = minX + (minX - nx);
      nvx = -nvx * CUSHION_RESTITUTION;
    } else if (nx > maxX) {
      nx = maxX - (nx - maxX);
      nvx = -nvx * CUSHION_RESTITUTION;
    }
    if (ny < minY) {
      ny = minY + (minY - ny);
      nvy = -nvy * CUSHION_RESTITUTION;
    } else if (ny > maxY) {
      ny = maxY - (ny - maxY);
      nvy = -nvy * CUSHION_RESTITUTION;
    }

    // Friction (velocity-dependent decay, per plan).
    const newSpeed = Math.hypot(nvx, nvy);
    const decay = Math.max(0, 1 - FRICTION_K_ROLL * dtSub * newSpeed);
    nvx *= decay;
    nvy *= decay;

    p = { x: nx, y: ny };
    v = { x: nvx, y: nvy };
    remaining -= dtSub;
  }

  return { pos: p, vel: v };
}

function checkPocketCapture(p: Vec2): boolean {
  for (const pocket of POCKET_POSITIONS) {
    if (distance(p, pocket) < POCKET_CAPTURE_RADIUS) return true;
  }
  return false;
}

function clone(v: Vec2): Vec2 {
  return { x: v.x, y: v.y };
}
