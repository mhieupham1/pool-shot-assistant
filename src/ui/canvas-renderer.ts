import {
  POCKET_POSITIONS,
  POCKET_RADIUS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from "../physics/constants";
import { UNCERTAINTY_RADIUS_M } from "../physics/confidence";
import { computeGhostBall } from "../physics/ghost-ball";
import type { Ball, Scene, Shot, Vec2, Viewport } from "../types";

const MARGIN_FRACTION = 0.05;
const CUSHION_FRACTION = 0.04;

const CONFIDENCE_TRAJ_COLOR: Record<Shot["confidence"], string> = {
  high: "#5eead4",   // teal
  medium: "#fbbf24", // amber
  low: "#f87171",    // brick
};

const CONFIDENCE_RING_STROKE: Record<Shot["confidence"], string> = {
  high: "rgba(94, 234, 212, 0.85)",
  medium: "rgba(251, 191, 36, 0.85)",
  low: "rgba(248, 113, 113, 0.85)",
};

const CONFIDENCE_RING_FILL: Record<Shot["confidence"], string> = {
  high: "rgba(94, 234, 212, 0.10)",
  medium: "rgba(251, 191, 36, 0.10)",
  low: "rgba(248, 113, 113, 0.10)",
};

export function computeViewport(canvasW: number, canvasH: number): Viewport {
  const usableW = canvasW * (1 - MARGIN_FRACTION * 2);
  const usableH = canvasH * (1 - MARGIN_FRACTION * 2);
  const pxPerM = Math.min(usableW / TABLE_WIDTH, usableH / TABLE_HEIGHT);
  const tablePxW = TABLE_WIDTH * pxPerM;
  const tablePxH = TABLE_HEIGHT * pxPerM;
  return {
    canvasW,
    canvasH,
    mPerPx: 1 / pxPerM,
    offsetX: (canvasW - tablePxW) / 2,
    offsetY: (canvasH - tablePxH) / 2,
  };
}

export function mToPx(v: Vec2, vp: Viewport): { x: number; y: number } {
  const pxPerM = 1 / vp.mPerPx;
  return {
    x: vp.offsetX + v.x * pxPerM,
    y: vp.offsetY + (TABLE_HEIGHT - v.y) * pxPerM,
  };
}

export function pxToM(px: { x: number; y: number }, vp: Viewport): Vec2 {
  return {
    x: (px.x - vp.offsetX) * vp.mPerPx,
    y: TABLE_HEIGHT - (px.y - vp.offsetY) * vp.mPerPx,
  };
}

function drawTable(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  vp: Viewport,
): void {
  const pxPerM = 1 / vp.mPerPx;
  const tablePxW = TABLE_WIDTH * pxPerM;
  const tablePxH = TABLE_HEIGHT * pxPerM;
  const cushionPx = Math.max(8, tablePxH * CUSHION_FRACTION);

  ctx.fillStyle = "#5a3a1a";
  ctx.fillRect(
    vp.offsetX - cushionPx,
    vp.offsetY - cushionPx,
    tablePxW + cushionPx * 2,
    tablePxH + cushionPx * 2,
  );

  ctx.fillStyle = "#0f5132";
  ctx.fillRect(vp.offsetX, vp.offsetY, tablePxW, tablePxH);

  drawRailNumberMarkers(ctx, vp, cushionPx, tablePxW, tablePxH);

  for (let i = 0; i < POCKET_POSITIONS.length; i++) {
    const pocket = POCKET_POSITIONS[i];
    if (!pocket) continue;
    const center = mToPx(pocket, vp);
    ctx.beginPath();
    ctx.arc(center.x, center.y, POCKET_RADIUS * pxPerM, 0, Math.PI * 2);
    ctx.fillStyle = scene.selectedPocket === i ? "#ffd24a" : "#111";
    ctx.fill();
    if (scene.selectedPocket === i) {
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawRailNumberMarkers(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  cushionPx: number,
  tablePxW: number,
  tablePxH: number,
): void {
  const markerR = Math.max(7, Math.min(12, cushionPx * 0.42));
  const topY = vp.offsetY - cushionPx * 0.52;
  const bottomY = vp.offsetY + tablePxH + cushionPx * 0.52;
  const leftX = vp.offsetX - cushionPx * 0.52;
  const rightX = vp.offsetX + tablePxW + cushionPx * 0.52;

  ctx.save();
  ctx.font = `${Math.max(10, markerR * 0.95)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 1; i <= 7; i++) {
    const x = vp.offsetX + (tablePxW * i) / 8;
    drawRailMarker(ctx, x, topY, String(i), markerR);
    drawRailMarker(ctx, x, bottomY, String(i), markerR);
  }

  for (let i = 1; i <= 3; i++) {
    const y = vp.offsetY + (tablePxH * i) / 4;
    drawRailMarker(ctx, leftX, y, String(i), markerR);
    drawRailMarker(ctx, rightX, y, String(i), markerR);
  }

  ctx.restore();
}

function drawRailMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  r: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 235, 180, 0.9)";
  ctx.fill();
  ctx.strokeStyle = "rgba(20, 12, 4, 0.65)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "#3b220e";
  ctx.fillText(label, x, y + 0.2);
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  color: string,
  vp: Viewport,
): void {
  const c = mToPx(ball.pos, vp);
  const r = ball.radius / vp.mPerPx;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 1;
  ctx.stroke();
}

export type InverseOverlay = {
  zone?: Vec2[] | null;
  targetPoint?: Vec2 | null;
  actualEndpoint?: Vec2 | null;
  showArrow?: boolean;
};

export type BankOverlay = {
  contact: Vec2;
  // The aim used while banking (virtual pocket). When present, the aim-X and
  // cue line are drawn against this virtual target instead of the real pocket.
  virtualPocket?: Vec2 | null;
};

export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  vp: Viewport,
  shot?: Shot | null,
  cueTraj?: Vec2[],
  objectTraj?: Vec2[],
  inverse?: InverseOverlay,
  bank?: BankOverlay | null,
): void {
  ctx.clearRect(0, 0, vp.canvasW, vp.canvasH);
  drawTable(ctx, scene, vp);
  if (inverse?.zone && inverse.zone.length >= 3) {
    drawReachableZone(ctx, inverse.zone, vp);
  }
  const cueColor = shot ? CONFIDENCE_TRAJ_COLOR[shot.confidence] : "#ffd24a";
  if (cueTraj && cueTraj.length > 1) {
    drawTrajectory(ctx, cueTraj, cueColor, vp, true);
  }
  if (objectTraj && objectTraj.length > 1) {
    drawTrajectory(ctx, objectTraj, "#34c759", vp, false);
  }
  if (shot && scene.selectedPocket !== null) {
    drawAimPoint(ctx, scene, vp, bank?.virtualPocket ?? null);
    drawCueLine(ctx, scene, vp, bank?.virtualPocket ?? null);
  }
  if (bank?.contact) {
    drawCushionContact(ctx, bank.contact, vp);
  }
  if (inverse?.targetPoint) {
    drawTargetPoint(ctx, inverse.targetPoint, vp);
  }
  if (
    inverse?.showArrow &&
    inverse.targetPoint &&
    inverse.actualEndpoint
  ) {
    drawClosestReachable(ctx, inverse.targetPoint, inverse.actualEndpoint, vp);
  }
  if (shot && cueTraj && cueTraj.length > 0) {
    const endpoint = cueTraj[cueTraj.length - 1];
    if (endpoint) {
      drawUncertaintyCircle(ctx, endpoint, shot, vp);
    }
  }
  drawBall(ctx, scene.objectBall, "#d62828", vp);
  drawBall(ctx, scene.cueBall, "#fafafa", vp);
}

// Dashed uncertainty ring around the cue ball's predicted stopping point.
// Radius and color come straight from shot.confidence so the visual matches the
// sidebar badge — the heuristic radii live in confidence.ts.
function drawUncertaintyCircle(
  ctx: CanvasRenderingContext2D,
  endpoint: Vec2,
  shot: Shot,
  vp: Viewport,
): void {
  const pxPerM = 1 / vp.mPerPx;
  const center = mToPx(endpoint, vp);
  const radiusPx = UNCERTAINTY_RADIUS_M[shot.confidence] * pxPerM;
  ctx.save();
  ctx.beginPath();
  ctx.arc(center.x, center.y, radiusPx, 0, Math.PI * 2);
  ctx.fillStyle = CONFIDENCE_RING_FILL[shot.confidence];
  ctx.fill();
  ctx.strokeStyle = CONFIDENCE_RING_STROKE[shot.confidence];
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.restore();
}

function drawReachableZone(
  ctx: CanvasRenderingContext2D,
  polygon: Vec2[],
  vp: Viewport,
): void {
  if (polygon.length < 3) return;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    if (!p) continue;
    const px = mToPx(p, vp);
    if (i === 0) ctx.moveTo(px.x, px.y);
    else ctx.lineTo(px.x, px.y);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(52, 199, 89, 0.18)";
  ctx.fill();
  ctx.strokeStyle = "rgba(52, 199, 89, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.restore();
}

function drawTargetPoint(
  ctx: CanvasRenderingContext2D,
  E: Vec2,
  vp: Viewport,
): void {
  const c = mToPx(E, vp);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, 7, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(96, 165, 250, 0.35)";
  ctx.fill();
  ctx.strokeStyle = "#60a5fa";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.x, c.y, 2, 0, Math.PI * 2);
  ctx.fillStyle = "#60a5fa";
  ctx.fill();
  ctx.restore();
}

function drawClosestReachable(
  ctx: CanvasRenderingContext2D,
  E: Vec2,
  actual: Vec2,
  vp: Viewport,
): void {
  const a = mToPx(E, vp);
  const b = mToPx(actual, vp);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;
  const headLen = Math.min(10, len * 0.35);
  const headAngle = Math.PI / 7;
  const headX = b.x - ux * headLen;
  const headY = b.y - uy * headLen;
  const leftX = headX - uy * headLen * Math.tan(headAngle);
  const leftY = headY + ux * headLen * Math.tan(headAngle);
  const rightX = headX + uy * headLen * Math.tan(headAngle);
  const rightY = headY - ux * headLen * Math.tan(headAngle);

  ctx.save();
  ctx.strokeStyle = "#f87171";
  ctx.fillStyle = "#f87171";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(leftX, leftY);
  ctx.lineTo(rightX, rightY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAimPoint(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  vp: Viewport,
  virtualPocket: Vec2 | null,
): void {
  if (scene.selectedPocket === null) return;
  const pocket = POCKET_POSITIONS[scene.selectedPocket];
  if (!pocket) return;
  const target = virtualPocket ?? pocket;
  const gb = computeGhostBall(
    scene.cueBall.pos,
    scene.objectBall.pos,
    target,
    scene.cueBall.radius,
  );
  if (!gb.valid) return;
  const c = mToPx(gb.aimPoint, vp);
  const size = 8;
  ctx.save();
  ctx.strokeStyle = "#ff3b30";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.x - size, c.y - size);
  ctx.lineTo(c.x + size, c.y + size);
  ctx.moveTo(c.x + size, c.y - size);
  ctx.lineTo(c.x - size, c.y + size);
  ctx.stroke();
  ctx.restore();
}

function drawCueLine(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  vp: Viewport,
  virtualPocket: Vec2 | null,
): void {
  if (scene.selectedPocket === null) return;
  const pocket = POCKET_POSITIONS[scene.selectedPocket];
  if (!pocket) return;
  const target = virtualPocket ?? pocket;
  const gb = computeGhostBall(
    scene.cueBall.pos,
    scene.objectBall.pos,
    target,
    scene.cueBall.radius,
  );
  if (!gb.valid) return;
  const a = mToPx(scene.cueBall.pos, vp);
  const b = mToPx(gb.ghost, vp);
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawCushionContact(
  ctx: CanvasRenderingContext2D,
  contact: Vec2,
  vp: Viewport,
): void {
  const c = mToPx(contact, vp);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#34c759";
  ctx.fill();
  ctx.strokeStyle = "#0a3a18";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawTrajectory(
  ctx: CanvasRenderingContext2D,
  points: Vec2[],
  color: string,
  vp: Viewport,
  dashed: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  if (dashed) ctx.setLineDash([4, 4]);
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!p) continue;
    const px = mToPx(p, vp);
    if (i === 0) ctx.moveTo(px.x, px.y);
    else ctx.lineTo(px.x, px.y);
  }
  ctx.stroke();
  ctx.restore();
}
