---
phase: 6
title: "Bank Shot"
status: pending
priority: P2
effort: "3h"
dependencies: [3, 4]
---

<!-- Updated: Red-Team Session 1 - added precondition: object ball must be > r from cushion before mirroring; otherwise mirror lies inside cushion and bank is geometrically impossible -->

# Phase 6: Bank Shot (1-cushion)

## Overview

Add bank-shot mode: when direct shot to pocket is blocked or geometrically poor, find a 1-cushion path. Uses mirror-image method: reflect pocket across cushion line, treat virtual pocket as direct target, compute ghost ball + aim.

## Requirements

- **Functional:** Toggle "Bank shot" → tool tries all 4 cushions, picks best valid one, draws bank trajectory (object ball: O → cushion contact → pocket). If no valid bank found, show message.
- **Non-functional:** Bank computation <50ms (4 candidates × <10ms each).

## Architecture

For each of 4 cushion lines:
1. Reflect chosen pocket `P` across cushion line → virtual pocket `P'`
2. Apply ghost-ball method with `P'` to get aim direction for cue ball
3. Validate: line from O through cushion contact to P does not intersect bi cái or leave table; cushion contact is within cushion span (not in pocket region)
4. Rank candidates by: smallest cut angle from cue-ball perspective

Object ball cushion bounce uses `angle in = angle out` (we ignore english on object ball — it's not the ball receiving spin).

```
src/physics/bank-shot.ts
```

## Related Code Files

- Create: `src/physics/bank-shot.ts`
- Modify: `src/solver/shot-solver.ts` (add bank shot branch when toggle on)
- Modify: `src/ui/controls.ts` (add bank toggle)
- Modify: `src/ui/canvas-renderer.ts` (draw object ball polyline through cushion contact)

## Implementation Steps

1. `bank-shot.ts`:
   ```ts
   computeBankShot(C, O, P, r, cushions) → { ghost: Vec2, cushionContact: Vec2, cushionIdx: number, cutAngle: number, valid: boolean }[] // candidates
   ```
   - For each cushion (4 lines representing table edges, inset by `r`):
     - **Precondition:** `distance(O, cushionLine) > r` — if object ball is touching or overlapping the cushion's playing-surface inset, mirroring produces a virtual pocket on the wrong side or inside the cushion. Skip this cushion candidate (mark `valid: false`, continue to next).
     - Compute `P_mirror = reflect(P, cushionLine)`
     - Compute ghost-ball position for shot O → P_mirror
     - Compute actual cushion contact point = intersection of line (O → P_mirror) with cushion line
     - Validate:
       - Cushion contact x/y within table bounds (not in pocket area: distance from any pocket > POCKET_RADIUS)
       - Line C → ghost is unblocked
       - Line O → cushion contact is unblocked
       - Line cushion contact → P is unblocked (no balls in the way)
     - cutAngle = angle between (ghost - C) and (P_mirror - O)
   - Return all valid candidates sorted by `|cutAngle|` ascending
   - `selectBestBank()` → first candidate, or `null` if empty
2. `shot-solver.ts` updates:
   - Add `useBank: boolean` to function signature
   - If `useBank`: call `computeBankShot`, use selected candidate's ghost + cut angle for `Shot`
   - If no valid bank: return `null`, UI shows "no bank found"
3. `controls.ts` updates: add "Bank shot" checkbox/toggle
4. `canvas-renderer.ts`:
   - Object trajectory becomes two segments: O → cushion contact → P
   - Visual marker at cushion contact (small dot)
5. Manual smoke test: place object ball behind cue ball relative to a pocket (direct shot impossible), enable bank — see 1-cushion path drawn

## Success Criteria

- [ ] Bank toggle visible, persists per session
- [ ] Bank computes for at least 3 of 4 test scenes (designed in Phase 8) where direct shot is awkward
- [ ] Cushion contact point is geometrically correct (verify: angle in = angle out at cushion)
- [ ] If no valid bank exists, UI shows "no bank found" message (no crash, no silent failure)
- [ ] Inverse solver still works with bank shots (uses bank ghost as new aim direction)
- [ ] Object ball touching same cushion being mirrored: candidate marked invalid, not crashed (verify with scene: object ball at y=r, mirror across bottom cushion → skipped)

## Risk Assessment

- **Pocket-on-cushion edge case:** cushion contact computed near a pocket — actually goes into pocket, not bounces. Mitigation: validate `distance(contact, anyPocket) > POCKET_RADIUS + r` before accepting.
- **Multiple banks have similar cut angles:** picking by `|cutAngle|` alone may not match player intuition. Mitigation: v1 ships with cut-angle pick, document trade-off. v2 could let user manually pick cushion.
- **English on cushion changes bank angle:** in real pool, L/R english at cushion makes ball deflect off natural angle. We ignore this in v1; bank computation assumes no english on object ball. Mitigation: document in UI tooltip ("bank computed without english").
- **Inverse solver doesn't know about bank:** if user toggles bank mid-solve, results may be inconsistent. Mitigation: re-run solver after bank toggle change.
