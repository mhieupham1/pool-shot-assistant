# Brainstorm: Ball Coverage Widget

**Date:** 2026-05-24
**Status:** Approved, ready for /ck:plan
**Feature:** Hiển thị % bi ảo che bi mục tiêu (sidebar widget)

## Problem
Người chơi cần biết bi ảo (ghost ball) che bao nhiêu phần bi mục tiêu để aim đúng trên bàn thật. App hiện chỉ có dấu X đỏ tại aim point + cutAngle ẩn — không trực quan với người chơi.

## Requirements

**Functional**
- Hiển thị 2 viên bi (object đỏ + ghost trắng mờ dashed) chồng nhau theo đúng % che phủ tính từ `cutAngle` hiện tại
- Label: `"72% — ¾ ball hit"` (cả % và tên chuẩn bida)
- Vị trí: sidebar phải (không thay canvas chính)

**Trigger:** `selectedPocket !== null && ghostBall.valid`. Nếu bank shot active → dùng `virtualPocket` (đồng bộ với `drawAimPoint`).

**Out of scope (v1):**
- Overlay 2 bi trên canvas bàn bida
- Animation
- Multi-pocket comparison

## Math

```
coverage_fraction = 1 - sin(cutAngle)
```

Định nghĩa: nhìn từ bi cái, chiếu bi ảo + bi mục tiêu lên mặt phẳng ⊥ line of sight → overlap width / object ball diameter.

| cutAngle | coverage | label |
|---|---|---|
| 0° | 100% | Full ball |
| ~14° | 75% | ¾ ball |
| 30° | 50% | ½ ball (half-ball) |
| ~49° | 25% | ¼ ball |
| 90° | 0% | Thin |

Boundaries: Full ≥95%, ¾ 65-95%, ½ 35-65%, ¼ 10-35%, Thin <10%.

## Files

| File | Change |
|---|---|
| `src/physics/ghost-ball.ts` | Add `computeBallCoverage(cutAngle): { fraction, percent, label }` |
| `src/ui/coverage-widget.ts` (new) | Render 2-ball SVG inline + label, ~120×80 |
| `src/ui/controls.ts` | Thêm section "Ball Coverage" trong HTML + gọi widget update trong `refresh()`. Pass `virtualPocket` nếu bank active |
| `index.html` | CSS `.coverage-widget` |
| `tests/ghost-ball-coverage.test.ts` (new) | Unit test boundaries + label mapping |

## Visual

- Container ~120×80 px, background `#1a1a1a`, border `1px solid #333`, radius 6
- Object ball: đỏ `#d62828`, ⌀ ~50px, cố định bên phải
- Ghost ball: fill `rgba(255,255,255,0.3)`, stroke `#fff` dashed `[3,2]`, cùng ⌀, chồng từ trái
- Offset 2 tâm = `2r_px × sin(cutAngle)` → 100% = trùng tâm, 50% = lệch 1r, 0% = chỉ tiếp xúc
- Label dưới: `"72% — ¾ ball"`, font 13px

## Risks
- **Low**: math độc lập, widget không đụng physics core
- **Edge case**: cutAngle ≈ 90° (tangent) → coverage ≈ 0 → vẽ 2 bi tiếp xúc, label "Thin (impossible)" hoặc grayed out
- **Bank shot**: cần truyền `virtualPocket` từ `main.ts` → controls (như canvas-renderer đang làm)

## Success Criteria
- Widget update real-time khi drag bi/chọn pocket/đổi slider
- Math khớp test: 30° cut → 50% (half-ball), 0° → 100%
- Bank shot active → coverage tính theo virtual pocket
- Hidden/placeholder khi ghost ball invalid

## Approach evaluated

| Option | Verdict |
|---|---|
| Top-down canvas overlay (2 bi tangent + label %) | Rejected — user muốn sidebar |
| Mini side-view POV panel | Rejected — overcomplicated |
| **Sidebar 2-ball widget với giả-overlap theo %** | ✅ **Chosen** — trực quan, độc lập canvas |

## Next
`/ck:plan` để tạo phase implementation.
