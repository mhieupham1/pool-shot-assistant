---
phase: 2
title: "Coverage Widget Renderer"
status: completed
priority: P1
effort: "1-1.5h"
dependencies: [1]
---

# Phase 2: Coverage Widget Renderer

## Overview
Standalone module render 2 viên bi (object + ghost) chồng nhau bằng inline SVG, label "% — tên". Pure render, không sync state — caller pass cutAngle + coverage.

## Requirements

**Functional**
- Export: `createCoverageWidget(container: HTMLElement)` → trả về `{ update(cutAngle: number | null): void, dispose(): void }`
- `update(null)` hoặc invalid → placeholder "—"
- `update(cutAngle)` → re-render SVG với offset = `2r × clamp(sin(cutAngle), 0, 1)`, hiển thị label
- `dispose()` → remove SVG + listeners khỏi container (an toàn cho HMR & re-attach)

**Non-functional**
- Không depend canvas-renderer (independent module)
- Không re-attach DOM mỗi update — chỉ update SVG attributes & text
- ~100 lines max

## Architecture

SVG inline trong container. 2 `<circle>` + 1 `<text>`. Coordinate space SVG viewBox 0 0 120 100. Ball radius = 22 px (đường kính 44).

```
viewBox: 0 0 120 100
object ball center: (75, 40)  — red #d62828
ghost ball center: (75 - offset, 40) — white rgba(255,255,255,0.3), stroke #fff dashed
where offset = 44 * sin(cutAngle)  // 0 → trùng tâm, 44 → tangent
text: "<percent>% — <label>"  at (60, 85)
```

## Related Code Files

- Create: `src/ui/coverage-widget.ts`

## Implementation Steps

1. Import `computeBallCoverage` từ `../physics/ghost-ball`
2. Setup function tạo SVG namespace elements, append vào container
3. Cache references: ghostCircle, objectCircle, labelText, placeholderEl
4. `update(cutAngle)`:
   - Nếu `cutAngle === null` → hide SVG (display:none) + show "—" placeholder
   - Else: tính `coverage = computeBallCoverage(cutAngle)`, `offset = 44 * Math.max(0, Math.min(1, Math.sin(cutAngle)))` (clamp tránh sin giảm khi cutAngle > π/2)
   - Set ghost `cx = 75 - offset`
   - Set label `${coverage.percent}% — ${coverage.label}` (label đã là VN, ví dụ "50% — Bi nửa")
5. `dispose()`: remove SVG + placeholder khỏi container, clear cached refs (idempotent)
6. Style: stroke ghost dashed `stroke-dasharray="3,2"`, opacity 0.85

<!-- Updated: Validation Session 1 - Labels are Vietnamese from BallCoverage.label -->

## Success Criteria

- [x] Module compiles, no TS errors
- [x] `update(0)` → ghost & object cùng tâm (offset 0), label "100% — Bi nguyên"
- [x] `update(Math.PI / 6)` → offset = 22px, label "50% — Bi nửa"
- [x] `update(null)` → placeholder "—" visible, SVG hidden
- [x] `dispose()` removes all DOM nodes; calling `update()` after dispose is no-op (or safely re-initializes)
- [x] No console errors khi gọi update nhiều lần

## Risk Assessment

- **SVG namespace**: dùng `document.createElementNS("http://www.w3.org/2000/svg", ...)` không phải `createElement`
- **Memory leak**: không add listener trong widget — chỉ DOM updates → safe
