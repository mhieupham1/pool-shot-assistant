---
phase: 3
title: "Sidebar Integration"
status: completed
priority: P1
effort: "1-1.5h"
dependencies: [2]
---

# Phase 3: Sidebar Integration

## Overview
Wire widget vào `controls.ts`: thêm DOM container trong panel, init widget khi attach, gọi `update()` mỗi lần `refresh()`. **Tái sử dụng `currentCutAngle(state)` đã có sẵn** (controls.ts:249-270) — không tạo helper mới.

## Requirements

**Functional**
- Section mới "Ball Coverage" nằm dưới `readouts` (trước `warning-list`)
- Widget reactive: drag bi, click pocket, toggle bank → update real-time
- Bank shot active (`state.useBank`) → `currentCutAngle` tự dùng `selectBestBank` candidate
- Khi `currentCutAngle(state) === null` → widget show "—"
- Khi `state.inverseUnreachable === true` → widget show "—" (không hiện coverage giả cho shot không reachable)

**Non-functional**
- Không breaking existing tests
- Không add deps mới
- CSS gọn (~10 lines)
- Widget dispose được gọi nếu controls re-attach (HMR safety)

## Architecture

`attachControls()` hiện trả về `{ refresh, setSolving }`. Sau init widget, trong `refresh()` reuse helper hiện có:

```ts
// trong refresh():
const cutAngle = state.inverseUnreachable ? null : currentCutAngle(state);
widget.update(cutAngle);
```

**`currentCutAngle(state)` đã làm đúng việc:**
1. Nếu `state.scene.selectedPocket === null` → return `null`
2. Nếu `state.useBank` → gọi `selectBestBank(cueBall.pos, objectBall.pos, pocket, cueBall.radius)` (canonical 4-arg signature) → trả về `bank.cutAngle` hoặc `null`
3. Else → `computeGhostBall(...)` → trả về `gb.cutAngle` hoặc `null`

Reuse này tránh DRY violation và đảm bảo widget luôn đồng bộ với cảnh báo (warnings dùng cùng cut angle).

**Mode-agnostic:** `currentCutAngle` không phân biệt forward/inverse vì cả 2 đều aim vào pocket. Chỉ thêm gate `state.inverseUnreachable` để ẩn widget khi solver inverse báo unreachable.

**Bank gate** dùng `state.useBank` (KHÔNG kiểm `state.bankContact`) — `bankContact` chỉ set trong inverse paths nên dùng nó sẽ làm widget blank ở forward+bank mode.

<!-- Updated: Red Team Review - Reuse existing currentCutAngle helper; add inverseUnreachable gate -->

## Related Code Files

- Modify: `src/ui/controls.ts` — HTML, init widget, update trong refresh, dispose khi cần
- Modify: `index.html` — CSS `.coverage-section`, `.coverage-widget`
- Read for context: `src/ui/controls.ts:249-270` (`currentCutAngle` helper to reuse)

## Implementation Steps

1. Import `createCoverageWidget` vào controls.ts (`currentCutAngle`, `selectBestBank`, `computeGhostBall` đã có sẵn)
2. Add HTML block:
   ```html
   <div class="coverage-section">
     <div class="coverage-label">Bi ảo che bi mục tiêu</div>
     <div id="coverage-widget" class="coverage-widget"></div>
   </div>
   ```
   Vị trí: sau `readouts` div, trước `warning-list`
3. Sau khi container đã setInnerHTML, query `#coverage-widget` và gọi `createCoverageWidget(el)` → store widget instance. Nếu attachControls bị gọi lại (HMR), gọi `widget.dispose()` trước khi tạo widget mới.
4. Trong `refresh()`: `const cutAngle = state.inverseUnreachable ? null : currentCutAngle(state); widget.update(cutAngle);`
5. Add CSS vào `index.html`:
   ```css
   .coverage-section { margin-bottom: 14px; }
   .coverage-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #aaa; margin-bottom: 6px; }
   .coverage-widget { background: #1a1a1a; border: 1px solid #333; border-radius: 6px; padding: 8px; min-height: 90px; display: flex; align-items: center; justify-content: center; color: #888; font-size: 13px; }
   ```
6. Run `npm run dev`, kiểm tra (cả forward và inverse mode):
   - Click pocket → widget hiện 2 bi + label VN
   - Drag bi → widget update
   - Toggle bank (forward mode) → coverage tính theo virtual pocket
   - Inverse + unreachable → widget hiện "—"
   - Switch mode forward/inverse → widget vẫn hoạt động
   - Bỏ chọn pocket → "—"
7. Run `npm run build` + `npm test` — all pass

## Success Criteria

- [ ] Widget hiển thị đúng vị trí trong sidebar (label "Bi ảo che bi mục tiêu")
- [ ] Update real-time với mọi state change ở cả forward + inverse mode
- [ ] Bank shot (forward, `state.useBank=true`) → coverage match cut angle với virtualPocket (qua `currentCutAngle`)
- [ ] Inverse mode + `state.inverseUnreachable=true` → "—"
- [ ] Placeholder "—" khi `currentCutAngle` trả `null` (chưa chọn pocket hoặc ghost invalid)
- [ ] Widget không leak khi HMR (dispose được gọi)
- [ ] `npm run build` pass
- [ ] `npm test` all green (no regressions)

## Risk Assessment

- **DRY**: Reuse `currentCutAngle` đảm bảo widget + warnings luôn đồng bộ. Nếu logic cut angle cần đổi, chỉ sửa 1 chỗ.
- **Bank gate**: Dùng `state.useBank` thôi — `bankContact` không phải bank-active flag.
- **Inverse unreachable**: Bắt buộc gate để tránh hiện coverage giả cho shot không thực hiện được.
- **Backward compat**: chỉ ADD, không xóa/đổi existing API → 0 risk.
