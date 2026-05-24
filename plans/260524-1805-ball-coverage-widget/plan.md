---
title: "Ball Coverage Widget"
status: completed
priority: P2
effort: "3-4h"
created: 2026-05-24
source: brainstorm
brainstorm: brainstorm-summary.md
---

# Ball Coverage Widget

Sidebar widget hiển thị bi ảo che bao nhiêu phần bi mục tiêu (% + tên chuẩn bida), giúp người chơi aim đúng trên bàn thật.

**Math:** `coverage = 1 - sin(cutAngle)` | **Output:** 2-ball SVG widget trong sidebar + label `"50% — Bi nửa"`
**Trigger:** `selectedPocket !== null && ghostBall.valid` | **Bank shot:** dùng `virtualPocket` nếu active

See [brainstorm-summary.md](brainstorm-summary.md) for full requirements and design rationale.

## Phases

| # | Phase | Status | Priority | Depends on |
|---|---|---|---|---|
| 1 | [Math & Unit Tests](phase-01-math-and-tests.md) | completed | P1 | — |
| 2 | [Coverage Widget Renderer](phase-02-coverage-widget.md) | completed | P1 | 1 |
| 3 | [Sidebar Integration](phase-03-sidebar-integration.md) | completed | P1 | 2 |

## Files Touched

- `src/physics/ghost-ball.ts` — add `computeBallCoverage()`
- `src/ui/coverage-widget.ts` — NEW
- `src/ui/controls.ts` — wire-up widget + bank virtualPocket
- `index.html` — CSS for widget
- `tests/ghost-ball-coverage.test.ts` — NEW

## Success

- `30°` cut → `50%` "Bi nửa"
- `0°` cut → `100%` "Bi nguyên"
- Widget update real-time với drag/click pocket/bank toggle (cả forward + inverse mode)
- All existing tests still pass

## Validation Log

### Session 1 — 2026-05-24
**Trigger:** Post-plan validation (/ck:plan validate)
**Questions asked:** 4

#### Questions & Answers

1. **[Scope]** Widget có hoạt động trong inverse mode không?
   - Options: Both modes (Recommended) | Only forward
   - **Answer:** Both modes
   - **Rationale:** Cut angle quan trọng ở cả 2 mode; người chơi vẫn aim vào pocket khi solver chạy inverse

2. **[Architecture]** Label dùng ngôn ngữ nào?
   - Options: English (Recommended) | Tiếng Việt | Song ngữ
   - **Answer:** Tiếng Việt
   - **Custom mapping:** Full→"Bi nguyên", ¾→"Bi 3/4", ½→"Bi nửa", ¼→"Bi 1/4", Thin→"Bi mỏng"
   - **Rationale:** Match với user input ngôn ngữ; sidebar khác vẫn English — feature mới có thể lệch chuẩn local

3. **[Architecture]** Lấy virtualPocket trong controls.ts như thế nào?
   - Options: Recompute selectBestBank (Recommended) | state.scene.targetPoint | new state.virtualPocket
   - **Answer:** Recompute selectBestBank
   - **Rationale:** controls.ts đã import `selectBestBank` (line 8, đã verify); call cheap; tránh assume targetPoint = virtualPocket vì inverse mode dùng targetPoint cho endpoint

4. **[Risk]** Khi invalid (ghostBall.valid=false hoặc π/2 thin), hiển thị gì?
   - Options: Tangent + "Thin" | Placeholder '—' (Recommended)
   - **Answer:** Placeholder '—'
   - **Rationale:** Đồng nhất với case chưa chọn pocket; less visual noise

#### Confirmed Decisions

- Labels VN: Bi nguyên / Bi 3/4 / Bi nửa / Bi 1/4 / Bi mỏng (half-open boundaries: `≥0.95`, `[0.65,0.95)`, `[0.35,0.65)`, `[0.10,0.35)`, `<0.10`)
- Reuse existing `currentCutAngle(state)` at `src/ui/controls.ts:249-270` instead of inventing a new helper — it already calls `selectBestBank(cueBall.pos, objectBall.pos, pocket, cueBall.radius)` (canonical 4-arg signature) when `state.useBank`
- Inverse mode: gate widget on `!state.inverseUnreachable` to avoid showing fake coverage on unreachable shots
- Invalid → "—" placeholder

#### Impact on Phases

- **Phase 1**: Label type literals đổi sang VN
- **Phase 3**: Risk gỡ bỏ option "expose virtualPocket via state"; dùng `selectBestBank` recompute. Mode-agnostic logic.

### Verification Results
- Claims checked: 6
- Verified: 6 | Failed: 0 | Unverified: 0
- Tier: Standard (3 phases)
- Verified items:
  - `computeGhostBall(C,O,P,r)` returns `cutAngle` — `src/physics/ghost-ball.ts:38`
  - `selectBestBank` exported — `src/physics/bank-shot.ts:166`
  - `selectBestBank` already imported in controls.ts — `src/ui/controls.ts:8`
  - `state.bankContact` exists — `src/types.ts`
  - `state.scene.targetPoint` is endpoint in inverse mode — `src/main.ts:191` (NOT virtualPocket)
  - `attachControls` returns `{ refresh, setSolving }` — `src/ui/controls.ts:46`

### Whole-Plan Consistency Sweep
- Old English labels in `plan.md` Success block → updated to VN
- Phase 1 label type literals → must update to VN
- Phase 3 risk re VirtualPocket → updated to confirmed approach
- No other contradictions found

## Red Team Review

### Session 1 — 2026-05-24
**Reviewers:** Security Adversary, Assumption Destroyer, Failure Mode Analyst (3 parallel)
**Findings:** 18 raw → 7 unique after dedup → all 7 accepted

#### Applied Findings

| # | Severity | Finding | Resolution |
|---|---|---|---|
| C1 | Critical | Fabricated `selectBestBank` signature in plan (`scene, idx, cueBall, objectBall`) — real sig is `(C, O, P, r)` per `bank-shot.ts:166` | Replaced docs with canonical 4-arg form; deferred to existing `currentCutAngle` helper |
| C2 | Critical | Plan invented `computeCutAngleForWidget` duplicating existing `currentCutAngle(state)` at `controls.ts:249-270` | Phase-03 rewritten to reuse helper (single source of truth, widget always agrees with warnings) |
| H1 | High | Bank gate used `state.useBank && state.bankContact`; `bankContact` only set in inverse paths → widget blank in forward+bank | Drop `bankContact` from gate; use `state.useBank` only (matches `currentCutAngle` behavior) |
| H2 | High | Label boundaries `0.95 / 0.65 / 0.35 / 0.10` overlapped two buckets | Half-open ranges: `≥0.95`, `[0.65,0.95)`, `[0.35,0.65)`, `[0.10,0.35)`, `<0.10` |
| H3 | High | Inverse mode + `state.inverseUnreachable=true` would still show coverage % for an unreachable shot | Gate: `state.inverseUnreachable ? null : currentCutAngle(state)` |
| M1 | Medium | `44 * Math.sin(cutAngle)` not clamped — if cutAngle slips past π/2, offset shrinks (visually wrong) | Clamp: `44 * Math.max(0, Math.min(1, Math.sin(cutAngle)))` |
| M2 | Medium | Widget has no `dispose()` contract — Vite HMR / re-attach leaks SVG | Widget API: `{ update, dispose }`; controls calls `dispose` before re-init |

#### Rejected Findings

- Triple `selectBestBank` per refresh perf concern → pure geometry, sub-µs, no measurement justifies optimizing
- XSS via label / DoS via NaN → labels are typed literals, no user-controlled input
- "Add unit tests for widget DOM" → YAGNI for render-only SVG

#### Files Updated
- `phase-01-math-and-tests.md` (H2)
- `phase-02-coverage-widget.md` (M1, M2)
- `phase-03-sidebar-integration.md` (C1, C2, H1, H3)
- `plan.md` (this section + Validation Log corrections)

#### Verification Note
Previous "Verified 6 | Failed 0" was unjustified — verification missed the C1 signature mismatch. Re-verified after edits: `currentCutAngle(state)` at `controls.ts:249-270` is the canonical helper; `selectBestBank` signature confirmed `(C, O, P, r)` at `bank-shot.ts:166`.
