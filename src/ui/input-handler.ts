import {
  POCKET_POSITIONS,
  POCKET_RADIUS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from "../physics/constants";
import type { AppMode, Scene, Vec2, Viewport } from "../types";
import { pxToM } from "./canvas-renderer";

type DragKind = "cue" | "object";
type DragState =
  | { kind: "idle" }
  | { kind: "dragging"; target: DragKind };

const POCKET_PICK_TOLERANCE = 0.01;
const BALL_PICK_TOLERANCE = 0.06;

function distance(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function clampBall(p: Vec2, r: number): Vec2 {
  return {
    x: Math.min(Math.max(p.x, r), TABLE_WIDTH - r),
    y: Math.min(Math.max(p.y, r), TABLE_HEIGHT - r),
  };
}

function clampToTable(p: Vec2): Vec2 {
  return {
    x: Math.min(Math.max(p.x, 0), TABLE_WIDTH),
    y: Math.min(Math.max(p.y, 0), TABLE_HEIGHT),
  };
}

function hitPocket(p: Vec2): number | null {
  for (let i = 0; i < POCKET_POSITIONS.length; i++) {
    const pocket = POCKET_POSITIONS[i];
    if (!pocket) continue;
    if (distance(p, pocket) <= POCKET_RADIUS + POCKET_PICK_TOLERANCE) {
      return i;
    }
  }
  return null;
}

function hitBall(p: Vec2, scene: Scene): DragKind | null {
  if (distance(p, scene.cueBall.pos) <= scene.cueBall.radius + BALL_PICK_TOLERANCE) {
    return "cue";
  }
  if (distance(p, scene.objectBall.pos) <= scene.objectBall.radius + BALL_PICK_TOLERANCE) {
    return "object";
  }
  return null;
}

function insideTable(p: Vec2): boolean {
  return p.x >= 0 && p.x <= TABLE_WIDTH && p.y >= 0 && p.y <= TABLE_HEIGHT;
}

export type ViewportProvider = () => Viewport;

export type HandlerHooks = {
  getViewport: ViewportProvider;
  getMode: () => AppMode;
  onSceneChange: () => void;
  onInverseTarget: (E: Vec2) => void;
};

export function attachHandlers(
  canvas: HTMLCanvasElement,
  scene: Scene,
  hooks: HandlerHooks,
): () => void {
  let drag: DragState = { kind: "idle" };
  let pressedOnPocket: number | null = null;
  let pressedEmpty = false;
  let pressClientX = 0;
  let pressClientY = 0;
  let activePointerId: number | null = null;
  let activeTouchId: number | null = null;
  const CLICK_MOVE_THRESHOLD_PX = 4;

  function clientToMeters(clientX: number, clientY: number): Vec2 {
    const rect = canvas.getBoundingClientRect();
    return pxToM(
      { x: clientX - rect.left, y: clientY - rect.top },
      hooks.getViewport(),
    );
  }

  function clearPointer(ev?: PointerEvent): void {
    if (ev && canvas.hasPointerCapture(ev.pointerId)) {
      canvas.releasePointerCapture(ev.pointerId);
    }
    activePointerId = null;
  }

  function beginInteraction(clientX: number, clientY: number): void {
    const p = clientToMeters(clientX, clientY);
    pressClientX = clientX;
    pressClientY = clientY;
    pressedEmpty = false;
    pressedOnPocket = null;

    const ballHit = hitBall(p, scene);
    if (ballHit) {
      drag = { kind: "dragging", target: ballHit };
      return;
    }
    const pocketHit = hitPocket(p);
    if (pocketHit !== null) {
      pressedOnPocket = pocketHit;
      return;
    }
    if (hooks.getMode() === "inverse" && insideTable(p)) {
      pressedEmpty = true;
    }
  }

  function moveInteraction(clientX: number, clientY: number): void {
    if (drag.kind !== "dragging") return;
    const p = clientToMeters(clientX, clientY);
    const ball = drag.target === "cue" ? scene.cueBall : scene.objectBall;
    ball.pos = clampBall(p, ball.radius);
    hooks.onSceneChange();
  }

  function endInteraction(clientX: number, clientY: number): void {
    if (drag.kind === "dragging") {
      drag = { kind: "idle" };
      pressedOnPocket = null;
      pressedEmpty = false;
      return;
    }
    const movedPx = Math.hypot(
      clientX - pressClientX,
      clientY - pressClientY,
    );
    const isClick = movedPx <= CLICK_MOVE_THRESHOLD_PX;
    if (pressedOnPocket !== null && isClick) {
      const p = clientToMeters(clientX, clientY);
      const releasedPocket = hitPocket(p);
      if (releasedPocket === pressedOnPocket) {
        scene.selectedPocket =
          scene.selectedPocket === releasedPocket ? null : releasedPocket;
        hooks.onSceneChange();
      }
    } else if (pressedEmpty && isClick && hooks.getMode() === "inverse") {
      const p = clampToTable(clientToMeters(clientX, clientY));
      hooks.onInverseTarget(p);
    }
    pressedOnPocket = null;
    pressedEmpty = false;
  }

  function onPointerDown(ev: PointerEvent): void {
    if (!ev.isPrimary || activePointerId !== null || activeTouchId !== null) return;
    ev.preventDefault();
    activePointerId = ev.pointerId;
    canvas.setPointerCapture(ev.pointerId);
    beginInteraction(ev.clientX, ev.clientY);
  }

  function onPointerMove(ev: PointerEvent): void {
    if (activePointerId !== ev.pointerId) return;
    ev.preventDefault();
    moveInteraction(ev.clientX, ev.clientY);
  }

  function onPointerUp(ev: PointerEvent): void {
    if (activePointerId !== ev.pointerId) return;
    ev.preventDefault();
    endInteraction(ev.clientX, ev.clientY);
    clearPointer(ev);
  }

  function touchById(list: TouchList): Touch | null {
    if (activeTouchId === null) return null;
    for (let i = 0; i < list.length; i++) {
      const touch = list.item(i);
      if (touch && touch.identifier === activeTouchId) return touch;
    }
    return null;
  }

  function onTouchStart(ev: TouchEvent): void {
    if (activePointerId !== null || activeTouchId !== null) return;
    const touch = ev.changedTouches.item(0);
    if (!touch) return;
    ev.preventDefault();
    activeTouchId = touch.identifier;
    beginInteraction(touch.clientX, touch.clientY);
  }

  function onTouchMove(ev: TouchEvent): void {
    const touch = touchById(ev.changedTouches);
    if (!touch) return;
    ev.preventDefault();
    moveInteraction(touch.clientX, touch.clientY);
  }

  function onTouchEnd(ev: TouchEvent): void {
    const touch = touchById(ev.changedTouches);
    if (!touch) return;
    ev.preventDefault();
    endInteraction(touch.clientX, touch.clientY);
    activeTouchId = null;
  }

  function resetDrag(): void {
    drag = { kind: "idle" };
    pressedOnPocket = null;
    pressedEmpty = false;
    activePointerId = null;
    activeTouchId = null;
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", resetDrag);
  canvas.addEventListener("touchstart", onTouchStart, { passive: false });
  window.addEventListener("touchmove", onTouchMove, { passive: false });
  window.addEventListener("touchend", onTouchEnd, { passive: false });
  window.addEventListener("touchcancel", resetDrag);
  window.addEventListener("blur", resetDrag);

  return () => {
    canvas.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", resetDrag);
    canvas.removeEventListener("touchstart", onTouchStart);
    window.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("touchend", onTouchEnd);
    window.removeEventListener("touchcancel", resetDrag);
    window.removeEventListener("blur", resetDrag);
  };
}
