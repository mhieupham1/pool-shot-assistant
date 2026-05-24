---
phase: 3
title: "Forward Physics"
status: complete
priority: P1
effort: "8h"
dependencies: [1]
---

<!-- Updated: Validation Session 1 - cited Dr. Dave PoolDr.org URLs in spin-model.ts; dropped spinSide param; added Vitest specs for geometry/ghost-ball/spin-model -->
<!-- Updated: Red-Team Session 1 - acknowledge 5ms budget is aspirational (profile-gate before Phase 5); strengthen tunneling guard (sub-step when |v|*Δt > r/2); add POCKET_CAPTURE_RADIUS constant; add simulate-shot.test.ts integration spec -->

# Phase 3: Forward Physics

## Overview

Implement deterministic forward-simulation: given a shot (cue position, target, power, spin), produce trajectories for both balls. Three modules: ghost-ball aim, spin heuristic for cue-ball post-collision direction, and trajectory integrator with cushion bounce + friction decay.

## Requirements

- **Functional:** Pure functions, no UI. `computeGhostBall(C, O, P) → aimPoint`. `simulateShot(scene, shot) → {cueTraj, objectTraj}`. Handles cushion bounce reflection, ball-ball collision, friction-based stopping. Vitest specs cover `geometry`, `ghost-ball`, `spin-model` (pure functions only).
- **Non-functional:** Single `simulateShot()` call **target < 5ms, hard ceiling 8ms** (will be called ~460× in inverse solver — 20×20 coarse + 8×8 refine). **Profile-gate before Phase 5:** run a 100-call benchmark on dev hardware; if avg > 8ms, drop Phase 5 coarse grid from 20×20 to 15×15 (225 + 64 = 289 sims) before integrating the solver.

## Architecture

Time-stepped integration (Δt = 1ms, max 5s sim time) is straightforward and debuggable. Each step: update positions by velocity, detect collisions, reflect, decay velocity by friction.

Spin model is a **post-collision direction modifier** only. Spin doesn't curve the path before collision (we ignore masse/swerve). Spin doesn't affect object ball direction (we ignore throw). v1 spin is 1D (top/bottom only — no L/R english). These are explicit v1 simplifications.

Spin formulas adapted from Dr. Dave Alciatore's published heuristics at PoolDr.org. Cite specific URLs as comments in `spin-model.ts` next to each formula.

```
src/physics/
├── ghost-ball.ts    aim point + cut angle
├── spin-model.ts    post-collision velocity from spin params
└── trajectory.ts    time-stepped integrator

tests/
├── geometry.test.ts
├── ghost-ball.test.ts
└── spin-model.test.ts
```

## Related Code Files

- Create: `src/physics/ghost-ball.ts`
- Create: `src/physics/spin-model.ts`
- Create: `src/physics/trajectory.ts`
- Create: `tests/geometry.test.ts`
- Create: `tests/ghost-ball.test.ts`
- Create: `tests/spin-model.test.ts`
- Create: `tests/simulate-shot.test.ts`

## Implementation Steps

1. `ghost-ball.ts`:
   ```ts
   computeGhostBall(C, O, P, r) → { ghost: Vec2, aimPoint: Vec2, cutAngle: number, valid: boolean }
   ```
   - `dir = normalize(P - O)`
   - `ghost = O - 2r * dir` (cue-ball center at impact)
   - `aimPoint = O - r * dir` (contact point on object ball)
   - `cutAngle = angleBetween(ghost - C, P - O)`
   - `valid = ghost is inside [r, W-r] × [r, H-r]` AND line C→ghost is unblocked by object ball
2. `spin-model.ts`:
   ```ts
   computeCueVelocityAfterCollision(C, ghost, O, P, power, spinTop, cutAngle) → Vec2
   ```
   - Add file-level comment block citing sources:
     ```ts
     // Spin heuristics adapted from Dr. Dave Alciatore (PoolDr.org):
     // - Stun/draw/follow basics: https://billiards.colostate.edu/faq/cb-control/
     // - 30°/90° rules (cut angle vs cue deflection): https://billiards.colostate.edu/faq/cb-control/90-rule/
     // - Spin transfer estimates: https://billiards.colostate.edu/faq/english/spin-transfer/
     // v1 simplification: 1D spin only (top/bottom). L/R english deferred to v2.
     ```
   - `stunDir = perp(normalize(P - O))` (perpendicular to OP, signed by C side) — Dr. Dave 90° rule
   - `backDir = -normalize(ghost - C)` (cue ball reverse direction) — draw
   - `forwardDir = normalize(ghost - C)` (cue ball forward) — follow / Dr. Dave 30° rule at thin cuts
   - Blend stun + draw + follow:
     - `weight_stun = 1 - |spinTop|`
     - `weight_draw = max(0, -spinTop)`
     - `weight_follow = max(0, spinTop)`
     - `direction = normalize(weight_stun*stunDir + weight_draw*backDir + weight_follow*forwardDir)`
   - Magnitude: `v0 = power * MAX_VELOCITY * spin_factor(cutAngle, spinTop)`
   - `spin_factor` formulas (Dr. Dave heuristics — cite URL inline at each formula):
     - stun: `(1 - cos(cutAngle))` (energy transfers to object ball at thicker hits)
     - draw: `cos(cutAngle) * 0.6` (constant tuned in Phase 8)
     - follow: `(1 - sin(cutAngle)) * 0.8`
   - Constants `MAX_VELOCITY`, `k_draw`, `k_follow` in `constants.ts`. Hardcode initial guesses; tune in Phase 8.
   - **No L/R english in v1.** Do not accept `spinSide` param.
3. `trajectory.ts`:
   ```ts
   simulateShot(scene, shot) → { cueTraj: Vec2[], objectTraj: Vec2[], potted: boolean }
   ```
   - Phase A: cue ball travels from `C` to `ghost` (check no cushion crossed; if crossed, abort with `valid: false`)
   - Phase B: at collision, compute object ball velocity = `power * MAX_VELOCITY * cos(cutAngle) * stunPortion` along OP direction
   - Phase B: compute cue ball velocity after collision via `spin-model`
   - Phase C: time-step integrate both balls in parallel:
     - On each step: check pocket containment (`distance(ballCenter, pocketCenter) < POCKET_CAPTURE_RADIUS`) → mark `potted`, halt that ball. `POCKET_CAPTURE_RADIUS = POCKET_RADIUS - r` (ball is fully inside pocket mouth, not just touching lip). Initial guess `POCKET_CAPTURE_RADIUS = 0.045m`; tune in Phase 8.
     - **Tunneling guard:** before each step, if `|v| * Δt > r/2`, sub-step that ball at `Δt' = (r/2) / |v|` until full Δt consumed. Prevents balls skipping past cushion or pocket at high velocity.
     - Check cushion crossing: if ball center crosses cushion line, reflect velocity, multiply by `CUSHION_RESTITUTION`
     - Check ball-ball collision (post-shot, rare in 2-ball scene; v1 can ignore but keep flagged)
     - Apply friction: `v *= (1 - FRICTION_K_ROLL * Δt * v.length)`
     - Stop ball when `|v| < 0.01 m/s`
   - Record positions every N steps to build polylines (avoid 5000-point arrays; sample every 20ms)
4. Vitest specs (`tests/*.test.ts`):
   - `geometry.test.ts`: vector ops (add/sub/dot/length/normalize), `reflect` across known normal, `lineCircleIntersect` for tangent / through-center / miss cases, `lineLineIntersect` for parallel / crossing / disjoint segments
   - `ghost-ball.test.ts`: straight-on shot (cutAngle ≈ 0), 30° cut (verify aim offset direction), ghost outside table → `valid: false`, ghost blocked by object ball (line C→ghost crosses object) → `valid: false`
   - `spin-model.test.ts`: `spinTop=0` straight-on → direction matches `stunDir`, `spinTop=-1` → direction ≈ `backDir`, `spinTop=+1` → direction ≈ `forwardDir`, weight blend sums correct at intermediate `spinTop` values
   - `simulate-shot.test.ts` (integration): straight stun shot from (0.5, 0.635) → object ball reaches pocket within capture radius; high-power cushion bounce reflects within 2° of (angle in = angle out); draw shot (`spinTop=-1`) → cue ball ends behind ghost-ball position; tunneling guard fires at `power=1.0` near cushion (no ball passes through cushion line)
   - Run via `npm run test`; all must pass before phase complete

## Success Criteria

- [ ] `computeGhostBall` returns correct aim for straight-on shot (cue → object → pocket aligned, cutAngle ≈ 0)
- [ ] `computeGhostBall` returns `valid: false` when ghost is outside table or behind object
- [ ] `simulateShot` with `spinTop=0` (stun) → cue ball travels perpendicular to OP direction after collision
- [ ] `simulateShot` with `spinTop=-1` (draw) → cue ball reverses direction
- [ ] `simulateShot` with `spinTop=+1` (follow) → cue ball continues forward
- [ ] Cushion bounce reflects angle correctly (angle of incidence = angle of reflection)
- [ ] Ball stops within reasonable time (< 5s sim time)
- [ ] One call < 5ms target / < 8ms hard ceiling on dev hardware; 100-call profile bench recorded before Phase 5 begins
- [ ] Tunneling guard prevents ball center from crossing cushion line at `power=1.0` from any starting position
- [ ] `POCKET_CAPTURE_RADIUS` constant defined in `constants.ts`, used in pocket-containment check
- [ ] `npm run test` passes for `geometry`, `ghost-ball`, `spin-model`, `simulate-shot` specs
- [ ] `spin-model.ts` contains Dr. Dave PoolDr.org URL citations at file header AND inline at each formula
- [ ] `computeCueVelocityAfterCollision` signature has no `spinSide` parameter

## Risk Assessment

- **Heuristic constants need tuning:** First numbers will be wrong. Mitigation: expose `MAX_VELOCITY`, `k_draw`, `k_follow` as named constants, tune in Phase 8 against test scenes.
- **Time-step instability:** Large velocity + small Δt mismatch causes tunneling through cushion. Mitigation: clamp `|v| * Δt < r` (ball can't travel more than its radius per step); subdivide step if needed.
- **Spin blend math is hand-wavy:** Real pool combines stun/draw/follow non-linearly. Mitigation: document the formula as "approximation"; verify post-collision direction matches expected qualitative behavior (Phase 8).
