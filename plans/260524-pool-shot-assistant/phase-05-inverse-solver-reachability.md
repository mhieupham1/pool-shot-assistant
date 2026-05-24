---
phase: 5
title: "Inverse Solver & Reachability"
status: pending
priority: P1
effort: "6h"
dependencies: [3, 4]
---

<!-- Updated: Validation Session 1 - grid 20×20 + 8×8 refine (not 50×50); "Computing..." spinner; tie-breaker lowest |spinTop|; perf budget <2s (not <100ms) -->
<!-- Updated: Red-Team Session 1 - clamp 8×8 refinement to domain [0.05,1]×[-1,1]; use rAF-chunked solve to avoid main-thread block; debounce inverse clicks (cancel in-flight solve on new click) -->

# Phase 5: Inverse Solver & Reachability

## Overview

Given scene + chosen pocket + target point E (where user wants cue ball to stop), find `(power, spinTop)` that lands cue ball closest to E. Also precompute the reachable zone on the table (where cue ball CAN possibly stop) so user gets visual feedback before clicking.

## Requirements

- **Functional:** Click on table in "inverse mode" → tool returns `(power, spinTop)` + actual endpoint via `simulateShot`. "Computing..." spinner displayed while solving. Reachable zone overlaid as polygon whenever scene changes. Click outside zone → tool highlights closest reachable point.
- **Non-functional:** Inverse solve **<2s** (20×20 coarse + 8×8 refinement ≈ 464 sims × ~4ms ≈ 1.85s budget). Spinner UI required because >100ms = perceptible. Reachability reuses coarse grid endpoints — no extra cost.

## Architecture

Inverse problem has 2 unknowns (`power`, `spinTop` — L/R english dropped from v1) and 2 constraints (target x, y). Grid search over (power, spinTop) ∈ [0.05, 1.0] × [-1, +1] with **20×20 = 400 coarse samples** (math reality check: original "<100ms for 2500 sims @ 5ms each" = 12.5s — impossible. 400 × ~4ms ≈ 1.6s, fits the <2s budget with spinner UI). Each sample calls `simulateShot` (Phase 3) and measures `distance(endpoint, E)`. Pick min-distance sample. **Tie-breaker: lowest `|spinTop|`** (prefer stun — more predictable in real play). Fallback tie-breaker: lowest `power`.

Refinement pass: **8×8 finer grid** around the coarse winner for sub-grid precision (~64 more sims ≈ 0.26s). Total ~1.85s with spinner UI displayed throughout.

Reachability zone = convex hull of all 400 coarse endpoints (cheap — same grid we already computed). Stored as polygon for renderer overlay.

```
src/solver/
├── inverse-solver.ts    grid search
└── reachability.ts      zone polygon
```

## Related Code Files

- Create: `src/solver/inverse-solver.ts`
- Create: `src/solver/reachability.ts`
- Modify: `src/ui/canvas-renderer.ts` (zone overlay, E marker, closest-reachable arrow)
- Modify: `src/ui/input-handler.ts` (mode toggle, click point E)
- Modify: `src/main.ts` (mode switch, recompute reachability on scene change)
- Modify: `src/types.ts` (`AppState.mode`, `AppState.reachableZone: Vec2[]`)

## Implementation Steps

1. `inverse-solver.ts`:
   ```ts
   solveInverseShot(scene, pocketIdx, E) → { shot: Shot, actualEndpoint: Vec2, distance: number, gridEndpoints: Vec2[] } | null
   ```
   - Compute ghost ball; return `null` if invalid
   - **Coarse grid:** `power ∈ [0.05, 1.0]` step ~0.05 → 20 values; `spinTop ∈ [-1, +1]` step 0.1 → 20 values → 400 samples
   - For each (p, s), build `Shot {angle: ghostAngle, power: p, spinTop: s}` (no `spinSide`), call `simulateShot`, measure dist from cue-ball stop point to E
   - Collect all endpoints into `gridEndpoints` (reused by reachability — no double work)
   - Find min-distance sample. **Tie-break: prefer lower `|spinTop|`** when multiple samples are within 5cm of E. Fallback tie-break: lower `power`.
   - **Refinement:** 8×8 grid around coarse winner with step = coarse step / 5 → 64 more sims. **Clamp refinement domain** to `[0.05, 1.0] × [-1.0, 1.0]` — if coarse winner is at an edge (e.g. `power=0.05`, `spinTop=-1`), the centered 8×8 region would extend past valid bounds; truncate to the valid sub-region. Apply same tie-break rules.
   - Return winner + the coarse `gridEndpoints` for reachability reuse; if best distance > 0.3m, flag as "unreachable" but still return closest
2. `reachability.ts`:
   ```ts
   computeReachableZone(gridEndpoints: Vec2[]) → Vec2[]
   ```
   - Accept endpoints from `solveInverseShot` (or recompute coarse grid if called independently)
   - Compute convex hull of endpoint cloud (alpha-shape deferred to v2)
   - Return polygon vertices in meters
   - No Web Worker needed — bundled into the inverse solve which already shows a spinner
3. `canvas-renderer.ts` additions:
   - `drawReachableZone(ctx, polygon, vp)` — semi-transparent green fill
   - `drawTargetPoint(ctx, E, vp)` — circle marker at clicked point
   - `drawClosestReachable(ctx, E, actualEndpoint, vp)` — arrow from E to actual when distance > threshold
4. `input-handler.ts` updates:
   - Mode toggle button: "Forward" / "Inverse" (radio-style)
   - In inverse mode: canvas click (not on ball/pocket) → set `scene.targetPoint = E`, trigger solver
   - **Spinner + non-blocking UX:** before invoking solver, show "Computing..." overlay. Run the solver in chunks via `requestAnimationFrame` — process ~50 grid samples per frame, yielding to the browser between frames so the spinner animates and the page stays responsive. Total wall time ≈ same ~2s but main thread never blocks for >16ms. (Simpler alternative: Web Worker — pick whichever the implementer finds cleaner.)
   - **Click debounce:** if a solve is in-flight when a new inverse click arrives, cancel the in-flight solve (set an `abort` flag the chunked loop checks each frame) and start fresh. Prevents queue-up of rapid clicks freezing the UI.
5. `main.ts` updates:
   - On `scene.selectedPocket` change AND inverse mode: precompute reachable zone
   - On `scene.targetPoint` change: run inverse solver, update `state.shot`, simulate to redraw trajectory
6. Manual smoke test: place balls, pick pocket, click inverse mode, click various points on table — tool should suggest sensible (power, spin), draw cue trajectory ending near click

## Success Criteria

- [ ] Inverse mode toggle visible, switches mode cleanly
- [ ] Reachable zone polygon drawn (semi-transparent green) after scene/pocket change
- [ ] Click inside zone → "Computing..." spinner visible during solve, then trajectory ends near click within **<2s**
- [ ] Click outside zone → tool returns closest reachable + arrow indicator
- [ ] Refinement pass (8×8) produces visibly better endpoint than coarse (20×20) winner
- [ ] Refinement grid clamped to `[0.05, 1.0] × [-1.0, 1.0]` — verify with edge case: coarse winner at `power=0.05` produces refinement region `[0.05, 0.15]` (truncated, not `[-0.05, 0.15]`)
- [ ] Stun-only scenarios (`spinTop=0` is best) handled: tie-breaker picks `|spinTop|` closest to 0
- [ ] Main thread never blocks for >16ms during solve (spinner animation visibly smooth in DevTools Performance tab)
- [ ] Rapid inverse clicks: new click cancels in-flight solve cleanly (no zombie solver, no stale result rendered)
- [ ] No UI lag on scene drag (reachability recompute happens after drag end, not during)
- [ ] No `spinSide` field anywhere in solver, Shot construction, or grid loop

## Risk Assessment

- **Grid search slower than budget:** 400 + 64 = 464 sims × 5ms each = 2.3s — over the <2s budget if `simulateShot` is at the slow end. Mitigation: profile `simulateShot` carefully in Phase 3; if it exceeds 4ms average, drop coarse grid to 15×15 = 225 samples. Spinner UX absorbs the variance either way.
- **Reachability hull miscomputed:** Convex hull of discrete samples may include unreachable interior points (false positives). Mitigation: closest-reachable arrow handles user clicks that "look inside hull but aren't really achievable" — distance > threshold drives the arrow.
- **Drag recomputes reachability:** continuous drag triggers many recomputes → freezes. Mitigation: recompute only on `pointerup` (drag end), not `pointermove`.
- **Solver returns degenerate spin:** picks `spinTop=1.0` (extreme follow) when stun would work equally well. Mitigation: tie-breaker prefers `|spinTop|` closer to 0 when multiple grid points are within 5cm of E. Documented in design rationale.
- **Spinner doesn't paint before block:** if `solveInverseShot` runs synchronously immediately after `showSpinner()`, browser may skip the spinner paint. Mitigation: wrap solver call in `setTimeout(_, 0)` or `requestAnimationFrame` to yield to paint.
