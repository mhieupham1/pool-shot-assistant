---
phase: 4
title: "Forward Shot UI"
status: complete
priority: P1
effort: "3h"
dependencies: [2, 3]
---

<!-- Updated: Validation Session 1 - 2D spin pad → 1D vertical slider; dropped L/R english from controls -->
<!-- Updated: Red-Team Session 1 - replaced non-standard orient="vertical" with CSS transform for cross-browser; added "Reset to suggested" button to success criteria -->

# Phase 4: Forward Shot UI

## Overview

Wire forward physics to UI. When user has both balls placed and pocket selected, tool auto-computes suggested shot and displays aim point + trajectories. User can override via power & spin sliders for realtime preview.

## Requirements

- **Functional:** Pocket selected → tool computes shot, draws aim X + cue-angle line + 2 trajectories. Power slider (0-100), 1D vertical spin slider (top/bottom only, -1 = full draw, +1 = full follow). Slider drag triggers realtime re-render. Numeric readout for angle, power %, spin value.
- **Non-functional:** Realtime preview latency < 16ms (60fps target during slider drag).

## Architecture

`shot-solver.ts` is the "forward facade": given scene + pocket, returns a default `Shot` object (full power stun by default — user tunes via sliders). `controls.ts` owns slider DOM elements outside canvas, mutates `Shot` state in-place via event listeners.

Application state expands:
```ts
AppState = { scene: Scene, shot: Shot, mode: 'forward' | 'inverse' }
```

`main.ts` becomes thin orchestrator wiring scene-change events, slider-change events, and trajectory-recompute calls.

## Related Code Files

- Create: `src/solver/shot-solver.ts`
- Create: `src/ui/controls.ts`
- Modify: `src/ui/canvas-renderer.ts` (add trajectory + aim point rendering)
- Modify: `src/main.ts` (wire shot recompute on scene/slider change)
- Modify: `src/types.ts` (add `AppState`)

## Implementation Steps

1. `shot-solver.ts`:
   ```ts
   solveDefaultShot(scene, pocketIdx) → Shot | null
   ```
   - Call `computeGhostBall` for chosen pocket
   - Return `null` if ghost invalid (cue can't reach without going through cushion)
   - Default: `power = 0.6, spinTop = 0` (stun, moderate force). No `spinSide` in v1.
   - Cue angle = direction from cue ball to ghost ball
   - Confidence based on cut angle (set in Phase 7; placeholder `'high'` for now)
2. `controls.ts`:
   - Create HTML `<aside>` panel beside canvas with:
     - Power slider `<input type="range" min="0" max="100">`
     - 1D vertical spin slider: standard `<input type="range" min="-100" max="100" value="0" class="spin-slider">` rotated 90° via CSS (`transform: rotate(-90deg)` + container width/height swap). The `orient="vertical"` HTML attribute is Firefox-only; CSS rotate works in all browsers. value/100 → `spinTop` in [-1, +1]; top of track (after rotation) = follow (+1), bottom = draw (-1), center = stun (0). Visual tick marks at -1/0/+1 with labels "Draw / Stun / Follow".
     - Readouts: cue angle (degrees), power %, spin value, confidence badge
   - `attachControls(state, onShotChange)` — bind events
3. `canvas-renderer.ts` additions:
   - `drawAimPoint(ctx, scene, shot, vp)` — small X on object ball at ghost-ball contact
   - `drawCueLine(ctx, scene, shot, vp)` — dashed line from cue ball through ghost-ball direction (showing cue stick aim)
   - `drawTrajectory(ctx, trajectory, color, vp)` — polyline for cue ball (yellow dashed) and object ball (green solid)
4. `main.ts` updates:
   - State machine: when `scene.selectedPocket` changes → call `solveDefaultShot` → simulate → render
   - When slider changes → mutate `state.shot` → simulate → render
   - Debounce render via rAF (avoid stacking redraws during fast slider drag)
5. Manual smoke test: drag balls, click pocket, see X + lines appear. Drag power slider — trajectory updates live.

## Success Criteria

- [x] Click pocket → aim X appears on object ball at correct ghost-ball contact point
- [x] Cue-angle line drawn from cue ball through ghost-ball direction
- [x] Object-ball trajectory (green) drawn from O to pocket
- [x] Cue-ball trajectory (yellow dashed) drawn from ghost-ball position to stop point
- [x] Power slider 0-100 → trajectory length scales accordingly
- [x] 1D vertical spin slider: drag up → follow shot (cue continues), drag down → draw shot (cue reverses), center → stun
- [x] Numeric readouts update live (no L/R english readout — only one spin number)
- [x] Realtime slider drag stays smooth (no visible lag)
- [x] No L/R english UI element exists (no 2D pad, no side spin slider)
- [x] "Reset to suggested" button restores `solveDefaultShot` values (power=0.6, spinTop=0) when clicked
- [x] Spin slider works in Chrome, Firefox, Safari (CSS-rotated, not Firefox-only `orient="vertical"`)

## Risk Assessment

- **Render thrashing:** raw input events fire >60fps. Mitigation: rAF-throttle; recompute trajectory in event handler but only request frame, never render synchronously.
- **Sliders + drag-drop interaction:** if controls overlap canvas, mouseup outside canvas missed. Mitigation: separate DOM regions, attach `pointerup` to `window` not canvas.
- **Confusion: "suggested shot" vs "user-tuned shot":** UI must clarify the displayed trajectory is whatever sliders say, not necessarily what tool suggests. Mitigation: include "Reset to suggested" button next to sliders.
