# Pool Shot Assistant — Brainstorm Summary

**Date:** 2026-05-24
**Status:** Approved, ready for `/ck:plan`

## Problem statement

Build interactive 2D web app for self-learning pool (9-foot WPA). Tool computes how to pocket object ball AND control cue ball stop position. Replaces mental ghost-ball + position-play math with visual aid.

## Requirements (locked)

| Item | Decision |
|---|---|
| Output type | Web app 2D, Canvas |
| Tech stack | Vanilla TypeScript + Canvas, no framework |
| Game type | Pool 6-pocket (8-ball/9-ball compatible) |
| Table | WPA 9-foot: 2.54m × 1.27m playing surface, ball 57.15mm |
| Physics | Basic geometry + heuristic spin (Dr. Dave's pool formulas) |
| Audience | Self-practice |
| Scope v1 | 1 cue ball + 1 object ball + 6 pockets + 1 shot |

## Approaches evaluated

### Physics fidelity
- ❌ Realistic (friction + restitution + throw + cushion-spin) — overkill, +2-3× LOC
- ✅ **Basic geometry + heuristic spin** — covers 80% cases, ~2200 LOC
- ❌ Geometry only no spin — loses position-play feature

### Spin handling
- ❌ Cut spin from v1 — kills position-play utility
- ✅ **Heuristic formulas** with explicit "approximation" UI marking
- ❌ Full physics solver — out of scope budget

### Position-play UX
- ❌ 3 boundary trajectories (stun/draw/follow fan) — weaker UX, user must visually pick
- ✅ **Inverse solver — user clicks point E, tool computes (power, spin)**
- ❌ Tool auto-suggests advantageous zone (Câu B) — needs multi-ball scene, out of v1

### Stack
- ❌ React + Vite — over-engineered for single-page tool
- ✅ **Vanilla TS + Canvas** — fastest to prototype, fewer files
- ❌ SVG — slower with many animated objects

## Final design

### Features

1. Drag-drop balls on canvas, click pocket to choose target
2. Forward compute: aim point, cue angle, suggested power+spin, trajectory both balls
3. **Inverse solve**: user clicks point E → tool finds (power, spin) for cue ball to stop there
4. Achievable zone overlay (precomputed when scene changes)
5. Uncertainty circle ±15cm scaled by cut angle
6. Confidence indicator: green (cut<30°) / yellow (30-60°) / red (>60° or bank)
7. Power & spin sliders for manual override, realtime trajectory preview
8. Bank shot 1-cushion toggle

### Architecture

```
src/
├── main.ts
├── ui/
│   ├── canvas-renderer.ts    table + balls + trajectories + zones
│   ├── input-handler.ts      drag balls, click pocket, click point E
│   └── controls.ts           sliders, toggles, confidence badge
├── physics/
│   ├── constants.ts          WPA dimensions, ball radius, friction k
│   ├── geometry.ts           vec2, line/circle intersect, reflect
│   ├── ghost-ball.ts         aim point computation
│   ├── bank-shot.ts          mirror cushion calculation
│   ├── spin-model.ts         draw/follow/english heuristic formulas
│   └── trajectory.ts         forward sim with friction + bounce
├── solver/
│   ├── shot-solver.ts        forward: scene+pocket → suggested shot
│   ├── inverse-solver.ts     inverse: scene+pocket+E → (power, spin)
│   └── reachability.ts       precompute achievable zone polygon
└── types.ts
```

### Core algorithms

**Ghost ball aim** — `O,P,r` → `A = O - 2r·n̂(P-O)`. Cut angle `θ = ∠(CG, OP)`.

**Bank shot 1-cushion** — reflect pocket P across each of 4 cushion lines → virtual pocket P'. Apply ghost ball with P'. Validate path C→cushion-point not blocked. Pick best cushion.

**Spin heuristic** (Dr. Dave references):
- Stun: cue perpendicular to OP, distance ∝ power × sin²(θ)
- Draw: backward along CG, distance ≈ k_draw × power × cos(θ) × spin_factor
- Follow: forward along CG, distance ≈ k_follow × power × (1 - sin θ) × spin_factor
- L/R english: ±~10° cushion bounce deflection

**Inverse solver** — grid 50×50 over (power 0-1, spin top-bottom -1 to +1). Forward-sim each. Pick min‖endpoint - E‖. Tie-breaker: lowest power. ~50ms.

**Reachability** — precompute when scene changes: sweep boundary of (power, spin) space, mark achievable endpoints. Output polygon for overlay.

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| Heuristic spin error 10-20cm at large cut angles | Confidence color + uncertainty circle. UI explicit "approximation" |
| Inverse solver misses true optimum (grid coarseness) | Fine-grid second pass around grid winner (refinement) |
| Calibrate `k_draw`, `k_follow` constants by guess | Hardcode from Dr. Dave's published values, expose as dev config |
| Bank shot picks wrong cushion when multiple valid | Pick shortest path / smallest cut angle |
| Canvas redraw lag on drag | Throttle to 60fps, recompute only on state change |
| User over-trusts precision | Uncertainty circle + confidence color + "approximation" label |

## Success criteria

- [ ] Drag balls + pick pocket → aim point correct (5 test scenes with expected angles)
- [ ] Slider power/spin → trajectory realtime update <16ms
- [ ] Click point E in achievable zone → (power, spin) returned <100ms
- [ ] Click E outside zone → tool suggests closest reachable point
- [ ] Uncertainty circle scales with cut angle (larger at high cut)
- [ ] Confidence color matches rule (green/yellow/red)
- [ ] Bank shot 1-cushion finds valid cushion ≥3/4 test scenes
- [ ] All shot computations marked "approximation" in UI

## Out of scope v1

- L/R english in inverse solve (top/bottom only)
- Multi-ball scenes (obstructing balls)
- Multi-shot planning (Câu B — tool suggests advantageous zone from next-ball context)
- 2+ cushion bounces for cue ball path
- Throw effect on object ball
- Masse / jump shots
- Mobile / touch input
- Realistic physics (friction tensor, restitution variance)

## Effort estimate

~2200 LOC, 3-4 person-days.

## Open questions

None — all requirements locked.

## Next steps

→ `/ck:plan` with this brainstorm as input.
