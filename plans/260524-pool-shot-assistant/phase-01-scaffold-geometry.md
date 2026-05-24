---
phase: 1
title: "Scaffold & Geometry"
status: complete
priority: P1
effort: "4h"
dependencies: []
---

<!-- Updated: Validation Session 1 - added Vitest dev dep + config; removed spinSide from Shot type -->

# Phase 1: Scaffold & Geometry

## Overview

Bootstrap Vite + TS project. Define core types and table constants. Implement vec2 math + line/circle primitives that the rest of the codebase depends on.

## Requirements

- **Functional:** Compilable TS project, `npm run dev` serves blank canvas. `geometry.ts` covers vec2 ops, line-line intersection, line-circle intersection, vector reflection across normal. Vitest configured and runnable (`npm run test`).
- **Non-functional:** Zero **runtime** deps (Vitest is dev-only). Strict TS config. All geometry functions pure (no state).

## Architecture

Greenfield repo. Single-page app, no routing. Module-per-concern under `src/`.

```
src/
├── main.ts
├── types.ts
└── physics/
    ├── constants.ts
    └── geometry.ts
```

Constants in meters (SI). Canvas pixel scale computed from table dimensions at runtime.

## Related Code Files

- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`
- Create: `src/main.ts`, `src/types.ts`
- Create: `src/physics/constants.ts`, `src/physics/geometry.ts`

## Implementation Steps

1. `npm create vite@latest . -- --template vanilla-ts`, prune boilerplate (no counter demo)
2. Set strict TS (`strict: true`, `noUncheckedIndexedAccess: true`)
3. Add Vitest as dev dep: `npm i -D vitest`. Create `vitest.config.ts` (jsdom not needed — pure functions). Add `"test": "vitest run"` and `"test:watch": "vitest"` to `package.json` scripts.
4. `src/physics/constants.ts`:
   - `TABLE_WIDTH = 2.54`, `TABLE_HEIGHT = 1.27` (m, WPA 9-foot playing surface)
   - `BALL_RADIUS = 0.028575` (m, 57.15mm diameter / 2)
   - `POCKET_RADIUS = 0.06` (corner pockets ~120mm)
   - `POCKET_POSITIONS: Vec2[6]` (4 corners + 2 mid-side)
   - `FRICTION_K_ROLL = 0.01` (rolling friction coefficient — tune later)
   - `CUSHION_RESTITUTION = 0.7` (energy retained on bounce)
5. `src/types.ts`:
   - `Vec2 = { x: number, y: number }`
   - `Ball = { pos: Vec2, radius: number }`
   - `Scene = { cueBall: Ball, objectBall: Ball, selectedPocket: number | null, targetPoint: Vec2 | null }`
   - `Shot = { angle: number, power: number, spinTop: number, confidence: 'high'|'medium'|'low' }` (v1: no `spinSide` — L/R english deferred to v2)
   - `Trajectory = { segments: Vec2[][]  }` (each segment is polyline)
6. `src/physics/geometry.ts`:
   - `add, sub, scale, dot, length, normalize, perp, distance`
   - `reflect(v: Vec2, normal: Vec2): Vec2` — vector reflection
   - `lineCircleIntersect(p1, p2, center, r): Vec2 | null` — nearest intersection point
   - `lineLineIntersect(p1, p2, p3, p4): Vec2 | null` — bounded segments
   - `angleBetween(v1, v2): number` — signed angle in radians
7. `src/main.ts`: minimal canvas bootstrap, draw empty rect
8. Run `npm run build` to verify compile; run `npm run test` (no specs yet → vitest reports "no tests found", exits 0 — OK)

## Success Criteria

- [x] `npm run dev` opens blank canvas in browser
- [x] `npm run build` succeeds with 0 TS errors
- [x] `npm run test` runs (exits 0 even with zero specs — wired correctly for Phase 3 to add specs)
- [x] All geometry functions have inline `// expected: X` comments for at least 1 test case each (informal validation)
- [x] `tsconfig.json` strict mode enabled
- [x] `Shot` type has no `spinSide` field

## Risk Assessment

- **Vite template drift:** newer Vite versions may scaffold differently. Mitigation: pin vite version or follow template's own README.
- **Unit conventions:** mixing meters/pixels mid-codebase causes bugs. Mitigation: comment everywhere. All `physics/` uses meters. Pixel conversion only in `ui/canvas-renderer.ts`.
