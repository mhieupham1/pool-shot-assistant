---
title: "Pool Shot Assistant v1"
status: pending
priority: P2
effort: "4-5d"
created: 2026-05-24
source: brainstorm
brainstorm: brainstorm.md
validated: 2026-05-24
---

# Pool Shot Assistant v1

Interactive 2D web app for self-learning pool. Computes shot params (aim, power, spin) for pocketing object ball AND positioning cue ball.

**Tech:** Vanilla TS + Canvas + Vitest (physics unit tests) | **Table:** WPA 9-foot | **Scope:** 2 balls, 1 pocket, 1 shot, top/bottom spin only (no L/R english in v1)
**Physics:** Geometry + heuristic spin formulas from Dr. Dave's PoolDr.org (cited inline)

See [brainstorm.md](brainstorm.md) for full requirements, evaluated approaches, and design rationale.

## Phases

| # | Phase | Status | Priority | Depends on |
|---|---|---|---|---|
| 1 | [Scaffold & Geometry](phase-01-scaffold-geometry.md) | complete | P1 | — |
| 2 | [Canvas Renderer & Scene](phase-02-canvas-renderer-scene.md) | complete | P1 | 1 |
| 3 | [Forward Physics](phase-03-forward-physics.md) | complete | P1 | 1 |
| 4 | [Forward Shot UI](phase-04-forward-shot-ui.md) | complete | P1 | 2, 3 |
| 5 | [Inverse Solver & Reachability](phase-05-inverse-solver-reachability.md) | pending | P1 | 3, 4 |
| 6 | [Bank Shot](phase-06-bank-shot.md) | complete | P2 | 3, 4 |
| 7 | [Confidence & Uncertainty UI](phase-07-confidence-uncertainty-ui.md) | complete | P2 | 4, 5 |
| 8 | [Verification](phase-08-verification.md) | complete | P1 | 5, 6, 7 |

## Key Dependencies

- Vite + TypeScript toolchain
- Browser Canvas 2D API
- Vitest (dev only — physics unit tests)
- No runtime deps (pure TS)

## Success Criteria (rollup from phases)

- Drag balls + pick pocket → aim point correct (5 test scenes)
- Inverse: click E → (power, spinTop) returned in **<2s with spinner UI**, bi cái dừng trong uncertainty circle
- Achievable zone (convex hull) overlay; click outside → closest-reachable arrow drawn
- Bank shot 1-cushion ≥3/4 test scenes
- Confidence color matches cut-angle rule
- UI marks all spin-based results as "approximation"
- Vitest unit tests pass for `geometry.ts`, `ghost-ball.ts`, `spin-model.ts`

## Out of Scope (deferred to v2+)

- L/R english entirely (not in forward sim, not in inverse solver, no spin pad axis for it)
- Multi-ball scenes
- Multi-shot planning (Câu B)
- 2+ cushion bounces
- Throw effect, masse, jump shots
- Mobile/touch

## Validation Log

### Session 1 — 2026-05-24

**Trigger:** Post-plan validation via `/ck:plan validate`
**Questions asked:** 7

#### Verification Results

- Tier: Full (8 phases) — but codebase is **greenfield**
- All `Related Code Files` are `Create:` only, no `Modify:`
- Fact Checker / Flow Tracer / Scope Auditor / Contract Verifier: N/A (no existing code to verify against)
- Claims checked: 0 | Verified: 0 | Failed: 0 | Unverified: 0
- Conclusion: verification pass not applicable for greenfield. Interview is primary gate.

#### Questions & Answers

1. **[Risks/Architecture]** Inverse solver performance — Phase 3 says `simulateShot <5ms`, Phase 5 claims 50×50 grid solves in <100ms. Actual: 5ms × 2500 = 12.5s, not 100ms.
   - Options: Coarser grid + spinner | Analytical estimator no cushion | Web Worker parallel | Accept 5-10s
   - **Answer:** Coarser grid + spinner (Recommended)
   - **Rationale:** Drops grid to 20×20=400 + 8×8=64 refinement → ~2s total. Acceptable UX with spinner. Keeps cushion sim accurate.

2. **[Assumptions]** Spin blend formula basis
   - Options: Dr. Dave PoolDr.org | Self-invented | Add physics engine
   - **Answer:** Dr. Dave formulas + cite (Recommended)
   - **Rationale:** Published, citable physics-grounded formulas. Add URL comments in `spin-model.ts`.

3. **[Scope/Architecture]** L/R english consistency between forward UI and inverse solver
   - Options: Drop L/R from v1 | Forward yes inverse no | Add L/R to inverse 3D grid
   - **Answer:** Chỉ top/bottom ở v1 (Recommended)
   - **Rationale:** Spin pad becomes 1D vertical slider. Removes `spinSide` field entirely. Simplifies forward sim + inverse grid + UI.

4. **[Risks]** Test framework for physics primitives
   - Options: Vitest for physics | Manual only | Full test suite + Playwright
   - **Answer:** Vitest cho physics modules (Recommended)
   - **Rationale:** Pure functions easy to unit test. Catches regressions during heuristic tuning. +~4h effort.

5. **[Architecture]** Inverse solver tie-breaker when multiple combos hit near E
   - Options: Prefer low |spinTop| (stun) | Prefer low power | Prefer high confidence
   - **Answer:** Prefer low spin (stun) (Recommended)
   - **Rationale:** Lower spin → more predictable in real play. Original "low power" tie-breaker was a UX guess.

6. **[Architecture]** Reachability zone visualization
   - Options: Convex hull + fallback arrow | Alpha-shape | Heatmap
   - **Answer:** Convex hull + fallback arrow (Recommended)
   - **Rationale:** Simple, false-positive risk handled by closest-reachable arrow when distance > threshold.

7. **[Scope]** `spinSide` field disposition under Q3 decision
   - Options: Drop entirely from v1 | Keep field unused
   - **Answer:** Bỏ hoàn toàn khỏi v1 (Recommended)
   - **Rationale:** YAGNI. Add back when L/R needed in v2.

#### Confirmed Decisions

- Inverse grid 20×20 + 8×8 refine, ~2s with spinner UI (not 50×50, not 100ms)
- Spin formulas: cite Dr. Dave PoolDr.org URLs in `spin-model.ts`
- v1 spin is 1D (top/bottom only); `spinSide` field removed from `Shot` type
- Spin pad UI: 1D vertical slider (not 2D pad)
- Vitest added for `geometry.ts`, `ghost-ball.ts`, `spin-model.ts`
- Inverse tie-breaker: lowest `|spinTop|`, fallback lowest power
- Reachability: convex hull, fallback closest-reachable arrow

#### Action Items

- [x] Phase 1: add Vitest dev dependency + config; remove `spinSide` from `Shot` type
- [x] Phase 3: cite Dr. Dave URLs in `spin-model.ts` comments; drop `spinSide` param; add Vitest specs for `geometry`, `ghost-ball`, `spin-model`
- [x] Phase 4: change 2D spin pad → 1D vertical slider; drop L/R from controls
- [x] Phase 5: change grid to 20×20 + 8×8 refinement; add "Computing..." spinner; tie-breaker = lowest `|spinTop|`; perf budget <2s (not <100ms)
- [x] Phase 7: confidence rule references `|spinTop|` only (no `spinSide`); update threshold comments
- [x] Phase 8: add Vitest run to verification step; remove S-scenes that test L/R english (none defined yet, safe)

#### Impact on Phases

- Phase 1: +1h (Vitest setup)
- Phase 3: +2h (Vitest specs + Dr. Dave citations)
- Phase 4: -1h (simpler 1D slider)
- Phase 5: no change (grid downsize cancels spinner work)
- Phase 7: no change (already used `|spinTop|`)
- Phase 8: +1h (run Vitest as part of verify)

**New total effort:** ~36h (~4-5 person-days). Updated `effort: "4-5d"` in frontmatter.

### Session 2 — 2026-05-24 (Red-Team)

**Trigger:** `/ck:plan red-team` after validation pass
**Reviewers:** 4 hostile lenses (Security Adversary, Failure Mode Analyst, Assumption Destroyer, Scope & Complexity Critic)
**Raw findings:** 30 → deduplicated to 15 → adjudicated 12 Accept / 2 Reject / 1 user-call (kept as-is)

#### Accepted findings + edits

- **C2 (Phase 3):** `simulateShot` <5ms is aspirational, not guaranteed. Added hard ceiling 8ms + profile-gate 100-call bench before Phase 5 starts. If avg >8ms, fall back to 15×15 coarse grid (225+64=289 sims).
- **C3 (Phase 3):** Cushion tunneling at high velocity. Added explicit sub-step rule: if `|v|*Δt > r/2`, sub-step at `Δt' = (r/2)/|v|`. Added Vitest assertion: tunneling guard fires at `power=1.0` near cushion.
- **H1 (Phase 5):** 8×8 refinement extended past domain when coarse winner was at edge. Added clamp to `[0.05,1.0] × [-1.0,1.0]`.
- **H2 (Phase 5):** `setTimeout(_,0)` doesn't yield enough; rapid clicks queue solves. Changed to rAF-chunked solve (~50 sims/frame) + abort flag for in-flight cancellation on new click.
- **H3 (Phase 8):** Tuning loop had no exit criteria. Added: hard cap 2 iterations; ALL must hold to stop — S1-S3 pass, ≥6/8 overall, no S1-S3 regression, Vitest passes. If not met after iteration 2, stop and report — don't silently lower bar.
- **H4 (Phase 3):** Pocket capture undefined. Added `POCKET_CAPTURE_RADIUS = POCKET_RADIUS - r` (≈0.045m initial); tuned in Phase 8.
- **H5 (Phase 6):** Object ball touching cushion → mirror lies inside cushion (impossible bank). Added precondition: `distance(O, cushionLine) > r` before mirroring; skip candidate if violated.
- **H7 (Phase 3):** Trajectory integration was not unit-tested (only `geometry`/`ghost-ball`/`spin-model`). Added `tests/simulate-shot.test.ts` covering stun-pot, cushion reflect angle, draw endpoint, tunneling guard.
- **M3 (Phase 4):** "Reset to suggested" button mentioned but not in success criteria. Added SC.
- **M4 (Phase 4):** `<input orient="vertical">` is Firefox-only. Switched to standard horizontal `<input type="range">` rotated via CSS `transform: rotate(-90deg)`. Added SC: works in Chrome/Firefox/Safari.
- **M5 (Phase 8):** S6/S7 both used "straight shot" — wouldn't actually test angled draw/follow. Changed S6 (20° cut + draw) and S7 (20° cut + follow).

#### Rejected findings

- **H6 (Dr. Dave URL version pin):** URLs at billiards.colostate.edu are stable enough. Date-of-access already implied in plan timestamp. Low ROI, YAGNI.
- **M1 (XSS / CSP missing):** Static page, no user-submitted content. Scene names are dev-controlled JSON. CSP nice-to-have but YAGNI for PIC.
- **M2 (Confidence rule borderline overlap):** Rules use `<` and `≥` consistently — non-overlapping. Borderline behavior at boundary is acceptable for heuristic.

#### User-call findings

- **C1 (Bank shot = v2 territory):** User confirmed bank shot stays in v1. P2 = priority *within* v1, not v2 deferral. No change.

#### Impact on Phases

- Phase 3: +2h (POCKET_CAPTURE_RADIUS const, sub-step guard, profile bench, `simulate-shot.test.ts`)
- Phase 4: +0h (slider change is lateral, button SC trivial)
- Phase 5: +1h (rAF chunking + abort flag is more involved than setTimeout)
- Phase 6: +0.5h (precondition check)
- Phase 8: +0.5h (exit criteria + S6/S7 redesign)

**New total effort:** ~40h (~5 person-days). `effort: "4-5d"` frontmatter still accurate.
