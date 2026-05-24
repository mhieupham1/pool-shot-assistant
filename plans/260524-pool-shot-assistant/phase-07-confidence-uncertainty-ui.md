---
phase: 7
title: "Confidence & Uncertainty UI"
status: complete
priority: P2
effort: "3h"
dependencies: [4, 5]
---

<!-- Updated: Validation Session 1 - confirmed confidence rule uses |spinTop| only; no spinSide reference (already aligned) -->

# Phase 7: Confidence & Uncertainty UI

## Overview

Make precision limits visible. Confidence indicator (green/yellow/red) based on cut angle and shot complexity. Uncertainty circle scaled by confidence around predicted endpoint. Achievable-zone overlay (Phase 5) styled to match. Explicit "approximation" labeling.

Goal: user never confuses heuristic suggestion with deterministic guarantee.

## Requirements

- **Functional:** Confidence color computed per shot (rule below). Uncertainty circle drawn around cue-ball endpoint, radius scaled by confidence level. UI badge shows "Approximation — heuristic spin model". Edge-case warnings (low power, blocked path).
- **Non-functional:** No additional compute cost (derived from existing shot data).

## Architecture

`confidence.ts` is a pure function from shot params + scene to confidence level + uncertainty radius. Renderer reads `shot.confidence` and draws appropriate visuals.

Confidence rule (v1, top/bottom spin only):
- `green` (high): cut angle < 30° AND no bank AND `|spinTop| < 0.5`
- `yellow` (medium): cut angle 30-60° OR `|spinTop| ≥ 0.5` OR bank shot
- `red` (low): cut angle > 60° OR (bank AND `|spinTop| ≥ 0.5`)

(L/R english is not in v1 — no `spinSide` term in this rule.)

Uncertainty radius:
- green: 7cm
- yellow: 15cm
- red: 25cm

These are heuristics, not measurements — calibrate against Phase 8 test scenes.

## Related Code Files

- Create: `src/physics/confidence.ts`
- Modify: `src/solver/shot-solver.ts` (compute confidence on each shot)
- Modify: `src/solver/inverse-solver.ts` (propagate confidence to result)
- Modify: `src/ui/canvas-renderer.ts` (draw uncertainty circle, color-tinted trajectory)
- Modify: `src/ui/controls.ts` (confidence badge, approximation notice)

## Implementation Steps

1. `confidence.ts`:
   ```ts
   computeConfidence(cutAngle, spinTop, isBank) → { level: 'high'|'medium'|'low', uncertaintyRadius: number }
   ```
2. `shot-solver.ts` + `inverse-solver.ts`: call `computeConfidence` and write into `Shot`
3. `canvas-renderer.ts`:
   - `drawUncertaintyCircle(ctx, endpoint, radius, level, vp)` — dashed circle, color by level
   - Cue trajectory color tinted by confidence (green=teal, yellow=amber, red=brick)
4. `controls.ts`:
   - Confidence badge in sidebar: colored chip with text "High / Medium / Low"
   - Static notice: "⚠ Spin-based predictions use approximation formulas. Real-world results may differ ±15cm."
   - Tooltip on uncertainty circle: "Predicted cue ball stop ± Xcm based on heuristic spin model"
5. Edge-case warnings (also in sidebar, shown conditionally):
   - "Low power — ball may not reach pocket" (power < 0.15 and distance to pocket > 1m)
   - "Ghost ball outside table — direct shot impossible. Try bank shot." (when ghost invalid)
   - "Cue path blocked by object ball" (when ghost is on far side of object from cue ball)

## Success Criteria

- [ ] Confidence badge shows correct color for: straight shot (green), 45° cut (yellow), 70° cut (red)
- [ ] Uncertainty circle visible around cue-ball endpoint, scales with confidence
- [ ] Trajectory tinted with confidence color
- [ ] "Approximation" notice always visible in sidebar
- [ ] Edge-case warnings appear for invalid scenarios; disappear when fixed
- [ ] Bank shot enables → confidence drops by one level

## Risk Assessment

- **Confidence thresholds arbitrary:** Cut-angle ranges are gut feel. Mitigation: tune in Phase 8 against test scenes; document chosen thresholds.
- **User ignores warnings:** Approximation notice may be visually dismissed. Mitigation: keep persistent, not a toast; use icon + color, not just text.
- **Visual clutter:** too many overlays (zone + uncertainty + aim X + trajectory + warnings) may overwhelm. Mitigation: layer ordering — most important visuals on top, semi-transparent fills for zones; provide "Hide overlays" toggle if needed.
