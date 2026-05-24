import type { Vec2 } from "../types";
import {
  POCKET_POSITIONS,
  POCKET_RADIUS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from "./constants";
import {
  add,
  angleBetween,
  distance,
  dot,
  length,
  scale,
  sub,
} from "./geometry";
import { computeGhostBall } from "./ghost-ball";

export type BankCandidate = {
  ghost: Vec2;
  aimPoint: Vec2;
  virtualPocket: Vec2;
  cushionContact: Vec2;
  cushionIdx: number;
  cutAngle: number;
  valid: boolean;
};

// Cushion identification. The "line" coordinate is the inset where a ball center
// rests against the cushion (one radius inside the rail), and is computed at
// runtime from BALL_RADIUS.
type CushionAxis = "x" | "y";
type CushionSide = "min" | "max";
type Cushion = { idx: number; axis: CushionAxis; side: CushionSide };

const CUSHIONS: readonly Cushion[] = [
  { idx: 0, axis: "x", side: "min" }, // left rail
  { idx: 1, axis: "x", side: "max" }, // right rail
  { idx: 2, axis: "y", side: "min" }, // bottom rail
  { idx: 3, axis: "y", side: "max" }, // top rail
];

function cushionLineCoord(c: Cushion, r: number): number {
  if (c.axis === "x") return c.side === "min" ? r : TABLE_WIDTH - r;
  return c.side === "min" ? r : TABLE_HEIGHT - r;
}

function reflectAcross(p: Vec2, c: Cushion, r: number): Vec2 {
  const line = cushionLineCoord(c, r);
  if (c.axis === "x") return { x: 2 * line - p.x, y: p.y };
  return { x: p.x, y: 2 * line - p.y };
}

function distanceToCushion(p: Vec2, c: Cushion, r: number): number {
  const line = cushionLineCoord(c, r);
  return Math.abs((c.axis === "x" ? p.x : p.y) - line);
}

// Intersection of segment p1→p2 with the cushion line. Returns null if the
// segment is parallel to the line or the intersection lies outside [p1,p2].
function intersectCushion(
  p1: Vec2,
  p2: Vec2,
  c: Cushion,
  r: number,
): Vec2 | null {
  const line = cushionLineCoord(c, r);
  if (c.axis === "x") {
    const dx = p2.x - p1.x;
    if (Math.abs(dx) < 1e-12) return null;
    const t = (line - p1.x) / dx;
    if (t < -1e-9 || t > 1 + 1e-9) return null;
    return { x: line, y: p1.y + (p2.y - p1.y) * t };
  }
  const dy = p2.y - p1.y;
  if (Math.abs(dy) < 1e-12) return null;
  const t = (line - p1.y) / dy;
  if (t < -1e-9 || t > 1 + 1e-9) return null;
  return { x: p1.x + (p2.x - p1.x) * t, y: line };
}

// Cushion contact must sit inside the playing surface and clear of pocket throats
// (else the ball drops in instead of bouncing). Threshold POCKET_RADIUS + r matches
// the simulator's pocket-capture allowance and gives a one-radius buffer.
function contactOnStraightCushion(contact: Vec2, r: number): boolean {
  if (contact.x < r - 1e-6 || contact.x > TABLE_WIDTH - r + 1e-6) return false;
  if (contact.y < r - 1e-6 || contact.y > TABLE_HEIGHT - r + 1e-6) return false;
  for (const pocket of POCKET_POSITIONS) {
    if (distance(contact, pocket) < POCKET_RADIUS + r) return false;
  }
  return true;
}

// Closest approach of segment p1→p2 to a static ball center; returns true when
// the segment center-line stays at least 2r away from `ballCenter`.
function segmentClearsBall(
  p1: Vec2,
  p2: Vec2,
  ballCenter: Vec2,
  r: number,
): boolean {
  const d = sub(p2, p1);
  const lenSq = dot(d, d);
  if (lenSq < 1e-12) return true;
  let t = dot(sub(ballCenter, p1), d) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const closest = add(p1, scale(d, t));
  return distance(closest, ballCenter) >= 2 * r - 1e-6;
}

// Returns all geometrically valid 1-cushion bank candidates from cue C to pocket P,
// sorted by ascending |cutAngle| (smaller cut = easier shot).
export function computeBankShot(
  C: Vec2,
  O: Vec2,
  P: Vec2,
  r: number,
): BankCandidate[] {
  const out: BankCandidate[] = [];

  for (const cushion of CUSHIONS) {
    // Object ball must clear the cushion by more than one radius — otherwise
    // mirroring puts the virtual pocket on the playing-surface side and the
    // bank is geometrically impossible.
    if (distanceToCushion(O, cushion, r) <= r) continue;

    const Pmirror = reflectAcross(P, cushion, r);

    // Solve as a "direct" shot to the virtual pocket. computeGhostBall already
    // checks playable-area + path-through-O.
    const gb = computeGhostBall(C, O, Pmirror, r);
    if (!gb.valid) continue;

    // The cushion contact is where the object ball's straight-line path to the
    // virtual pocket crosses the cushion inset line.
    const contact = intersectCushion(O, Pmirror, cushion, r);
    if (!contact) continue;
    if (!contactOnStraightCushion(contact, r)) continue;

    // Static obstruction checks against the cue ball. The cue ball's own path
    // (C → ghost) was already validated by computeGhostBall against the object.
    if (!segmentClearsBall(O, contact, C, r)) continue;
    if (!segmentClearsBall(contact, P, C, r)) continue;

    const opMirror = sub(Pmirror, O);
    if (length(opMirror) < 1e-9) continue;
    const cgDir = sub(gb.ghost, C);
    const cutAngle = Math.abs(angleBetween(cgDir, opMirror));

    out.push({
      ghost: gb.ghost,
      aimPoint: gb.aimPoint,
      virtualPocket: Pmirror,
      cushionContact: contact,
      cushionIdx: cushion.idx,
      cutAngle,
      valid: true,
    });
  }

  out.sort((a, b) => a.cutAngle - b.cutAngle);
  return out;
}

export function selectBestBank(
  C: Vec2,
  O: Vec2,
  P: Vec2,
  r: number,
): BankCandidate | null {
  const list = computeBankShot(C, O, P, r);
  return list.length > 0 ? list[0]! : null;
}
