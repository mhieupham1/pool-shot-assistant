---
phase: 2
title: "Canvas Renderer & Scene"
status: complete
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 2: Canvas Renderer & Scene

## Overview

Render pool table, balls, pockets to canvas with proper pixel scaling. Implement drag-drop for balls + pocket click selection. Output: visual scene user can manipulate, no shot logic yet.

## Requirements

- **Functional:** Pool table renders proportionally (2:1 ratio). Both balls draggable within table bounds. Pockets clickable, selected pocket highlighted. Window resize → canvas recomputes scale.
- **Non-functional:** Drag is smooth (60fps). Logic uses meters internally; pixel conversion only at draw/event boundary.

## Architecture

`canvas-renderer.ts` is pure (no state): takes `Scene`, draws everything. `input-handler.ts` owns event bindings, mutates `Scene` via callbacks. `main.ts` is the loop: `scene → render → wait for event → mutate scene → render`.

Coordinate system: physics in meters, origin at table's bottom-left corner. Canvas: y-axis flipped (origin top-left). Renderer handles inversion.

## Related Code Files

- Create: `src/ui/canvas-renderer.ts`
- Create: `src/ui/input-handler.ts`
- Modify: `src/main.ts`, `src/types.ts` (add `Viewport = { canvasW, canvasH, mPerPx, offsetX, offsetY }`)

## Implementation Steps

1. `canvas-renderer.ts`:
   - `computeViewport(canvasW, canvasH): Viewport` — fit table with 5% margin, preserve aspect ratio
   - `mToPx(v: Vec2, vp): {x: number, y: number}` — meters → canvas pixels (flip y)
   - `pxToM(px, vp): Vec2` — inverse for event handling
   - `drawTable(ctx, vp)` — green felt rect + brown cushions + 6 pocket circles. Highlight selected pocket in yellow.
   - `drawBall(ctx, ball, color, vp)` — white for cue, solid color for object
   - `drawScene(ctx, scene, vp)` — orchestrates above
2. `input-handler.ts`:
   - `attachHandlers(canvas, scene, vp, onChange)` — mousedown/move/up
   - Hit-test: which ball (or pocket) is at cursor? Use ball/pocket radius + small tolerance
   - Drag state machine: `idle → dragging-cue → idle`, `idle → dragging-object → idle`
   - Constrain dragged ball within `[r, TABLE_WIDTH - r] × [r, TABLE_HEIGHT - r]`
   - Pocket click (mousedown, no drag): set `scene.selectedPocket = index`
   - Call `onChange()` to trigger re-render
3. `main.ts`:
   - Init canvas full-window
   - Default scene: cue at (0.6, 0.6), object at (1.5, 0.7), no pocket selected
   - `requestAnimationFrame` loop calls `drawScene`
   - Window resize → recompute viewport
4. Manual smoke test: drag balls around, click pockets

## Success Criteria

- [x] Pool table renders with correct 2:1 aspect ratio
- [x] 6 pockets visible at 4 corners + 2 mid-sides
- [x] Both balls draggable; can't leave table playing surface
- [x] Click pocket → it highlights yellow, click again → deselect
- [x] Window resize → table re-fits without distortion
- [x] No console errors

## Risk Assessment

- **HiDPI / Retina blurriness:** Canvas needs `devicePixelRatio` scaling. Mitigation: set `canvas.width = clientWidth * dpr`, scale context, set CSS dimensions separately.
- **Event coordinate math errors:** Off-by-one with `clientX/Y` vs canvas. Mitigation: use `getBoundingClientRect()` consistently.
- **Pocket click vs drag conflict:** click on pocket might also start drag. Mitigation: pocket hit-test takes priority; if `mousedown` on pocket AND no ball within tolerance, treat as click.
