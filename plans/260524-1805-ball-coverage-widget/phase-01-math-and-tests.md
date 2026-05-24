---
phase: 1
title: "Math & Unit Tests"
status: completed
priority: P1
effort: "30m"
dependencies: []
---

# Phase 1: Math & Unit Tests

## Overview
Add `computeBallCoverage(cutAngle)` to ghost-ball.ts. Returns fraction (0..1), percent (rounded int), label (chuẩn bida). Cover unit tests cho boundaries.

## Requirements

**Functional**
- Input: `cutAngle` (radians, 0..π/2) — đã có từ `computeGhostBall()`
- Output: `{ fraction: number, percent: number, label: string }`
- Formula: `fraction = 1 - sin(cutAngle)`, clamp [0, 1]
- Label mapping (Vietnamese, half-open boundaries — no overlap):
  - `≥ 0.95` → `"Bi nguyên"`
  - `[0.65, 0.95)` → `"Bi 3/4"`
  - `[0.35, 0.65)` → `"Bi nửa"`
  - `[0.10, 0.35)` → `"Bi 1/4"`
  - `< 0.10` → `"Bi mỏng"`

<!-- Updated: Validation Session 1 - Labels switched to Vietnamese per user decision -->

**Non-functional**
- Pure function, no side effects
- Branch boundaries chính xác (inclusive lower, exclusive upper trừ Full)

## Architecture

Single exported function trong `src/physics/ghost-ball.ts`. Không tách file riêng — DRY với `computeGhostBall` (cùng module).

```ts
export type BallCoverage = {
  fraction: number;
  percent: number;
  label: "Bi nguyên" | "Bi 3/4" | "Bi nửa" | "Bi 1/4" | "Bi mỏng";
};

export function computeBallCoverage(cutAngle: number): BallCoverage;
```

## Related Code Files

- Modify: `src/physics/ghost-ball.ts` — append function + type export
- Create: `tests/ghost-ball-coverage.test.ts` — vitest cases

## Implementation Steps

1. Add `BallCoverage` type và `computeBallCoverage()` vào ghost-ball.ts (sau `computeGhostBall`)
2. Clamp logic: `Math.max(0, Math.min(1, 1 - Math.sin(cutAngle)))`
3. Label lookup theo half-open boundaries trên (lower inclusive, upper exclusive; Full bucket inclusive lower bound `≥0.95` extends to 1.0)
4. Tạo test file với cases:
   - `cutAngle = 0` → fraction 1.0, percent 100, "Bi nguyên"
   - `cutAngle = π/6` (30°) → fraction 0.5, percent 50, "Bi nửa"
   - `cutAngle = π/2` (90°) → fraction 0, percent 0, "Bi mỏng"
   - Boundaries: exactly `0.95` → "Bi nguyên"; exactly `0.65` → "Bi 3/4"; exactly `0.35` → "Bi nửa"; exactly `0.10` → "Bi 1/4"
   - cutAngle âm hoặc > π/2 → clamp về [0,1]
5. Run `npm test` — pass all

## Success Criteria

- [ ] Type `BallCoverage` exported với label literal VN
- [ ] `computeBallCoverage(0).percent === 100` và label === "Bi nguyên"
- [ ] `computeBallCoverage(Math.PI / 6).percent === 50` và label === "Bi nửa"
- [ ] Label boundary tests pass
- [ ] `npm test` green
- [ ] `npm run build` no TS errors

## Risk Assessment

- **Floating point ở boundary**: dùng `>=` cho lower bound, snap percent về int qua `Math.round`. Test với `Math.PI/6` cho 50% chính xác.
- Không risk khác — pure math.
