import {
  BALL_RADIUS,
  POCKET_POSITIONS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from "../physics/constants";
import { computeConfidence, UNCERTAINTY_RADIUS_M } from "../physics/confidence";
import { selectBestBank } from "../physics/bank-shot";
import { angleBetween, distance, length, sub } from "../physics/geometry";
import { computeGhostBall } from "../physics/ghost-ball";
import { solveDefaultShot, DEFAULT_POWER, DEFAULT_SPIN_TOP } from "../solver/shot-solver";
import type { AppMode, AppState, Shot, Vec2 } from "../types";
import { createCoverageWidget, type CoverageWidget } from "./coverage-widget";

const widgetByContainer = new WeakMap<HTMLElement, CoverageWidget>();

export type ControlsCallbacks = {
  onShotChange: () => void;
  onModeChange: (mode: AppMode) => void;
  onBankToggle: (useBank: boolean) => void;
};

const POWER_TO_SLIDER = 100;
const SPIN_TO_SLIDER = 100;
const LOW_POWER_THRESHOLD = 0.15;
const LOW_POWER_MIN_DISTANCE_M = 1.0;

function uncertaintyCm(level: Shot["confidence"]): number {
  return Math.round(UNCERTAINTY_RADIUS_M[level] * 100);
}

const CONFIDENCE_LABEL: Record<Shot["confidence"], string> = {
  high: "cao",
  medium: "trung bình",
  low: "thấp",
};

function confidenceLabel(level: Shot["confidence"]): string {
  return CONFIDENCE_LABEL[level];
}

type WarningCode = "low-power" | "ghost-outside" | "path-blocked" | "no-bank";

const WARNING_LABEL: Record<WarningCode, string> = {
  "low-power": "Lực yếu — bi có thể không tới được lỗ.",
  "ghost-outside": "Bi ảo nằm ngoài bàn — không thể đánh trực tiếp. Hãy thử đánh băng.",
  "path-blocked": "Đường đi của bi cái bị bi mục tiêu chặn.",
  "no-bank": "Không có đường băng 1 chạm hợp lệ đến lỗ này.",
};

// Builds the side panel DOM, wires slider events to mutate state.shot in place, and
// returns an updater so the caller can refresh readouts after external changes
// (drag balls, click pocket, "Reset to suggested").
export function attachControls(
  container: HTMLElement,
  state: AppState,
  cb: ControlsCallbacks,
): { refresh: () => void; setSolving: (solving: boolean) => void } {
  container.innerHTML = `
    <div class="controls-panel">
      <h2 class="controls-title">Điều Khiển Cú Đánh</h2>
      <div class="mode-toggle" role="radiogroup" aria-label="Chế độ giải">
        <button type="button" class="mode-btn" data-mode="forward" role="radio" aria-checked="true">Thuận</button>
        <button type="button" class="mode-btn" data-mode="inverse" role="radio" aria-checked="false">Ngược</button>
      </div>
      <div class="bank-toggle">
        <label>
          <input type="checkbox" id="bank-toggle" />
          <span>Đánh băng (1 chạm)</span>
        </label>
        <p class="bank-hint" id="bank-hint">Đường băng tính không có xoáy ngang.</p>
      </div>
      <div class="control-group">
        <label for="power-slider">Lực <span id="power-readout">--</span></label>
        <input type="range" id="power-slider" min="0" max="100" value="60" />
      </div>
      <div class="control-group spin-group">
        <label>Xoáy <span id="spin-readout">--</span></label>
        <div class="spin-wrap">
          <div class="spin-labels">
            <span>Lên</span>
            <span>Bằng</span>
            <span>Lùi</span>
          </div>
          <div class="spin-track">
            <input type="range" id="spin-slider" class="spin-slider" min="-100" max="100" value="0" step="1" />
          </div>
        </div>
      </div>
      <div class="readouts">
        <div class="readout-row"><span>Góc</span><span id="angle-readout">--</span></div>
        <div class="readout-row"><span>Độ tin cậy</span><span id="confidence-readout" class="badge">--</span></div>
        <div class="readout-row"><span>Sai số điểm dừng ±</span><span id="uncertainty-readout">--</span></div>
        <div class="readout-row inverse-only"><span>Lệch điểm dừng</span><span id="end-offset-readout">--</span></div>
      </div>
      <div class="coverage-section">
        <div class="coverage-label">Bi ảo che bi mục tiêu</div>
        <div id="coverage-widget" class="coverage-widget"></div>
      </div>
      <ul class="warning-list" id="warning-list" role="alert" aria-live="polite"></ul>
      <button type="button" id="reset-button" class="reset-button">Đặt lại theo gợi ý</button>
      <p class="hint" id="hint">Kéo bi và bấm vào một lỗ để tính cú đánh.</p>
      <p class="approximation-notice" role="note">
        <span class="approximation-icon" aria-hidden="true">⚠</span>
        <span>Dự đoán dựa trên xoáy dùng công thức xấp xỉ. Kết quả thực tế có thể chênh ±15 cm.</span>
      </p>
    </div>
  `;

  const powerSlider = container.querySelector<HTMLInputElement>("#power-slider");
  const spinSlider = container.querySelector<HTMLInputElement>("#spin-slider");
  const powerReadout = container.querySelector<HTMLElement>("#power-readout");
  const spinReadout = container.querySelector<HTMLElement>("#spin-readout");
  const angleReadout = container.querySelector<HTMLElement>("#angle-readout");
  const confidenceReadout = container.querySelector<HTMLElement>("#confidence-readout");
  const uncertaintyReadout = container.querySelector<HTMLElement>("#uncertainty-readout");
  const endOffsetReadout = container.querySelector<HTMLElement>("#end-offset-readout");
  const warningList = container.querySelector<HTMLElement>("#warning-list");
  const resetButton = container.querySelector<HTMLButtonElement>("#reset-button");
  const hint = container.querySelector<HTMLElement>("#hint");
  const bankToggle = container.querySelector<HTMLInputElement>("#bank-toggle");
  const modeButtons = Array.from(container.querySelectorAll<HTMLButtonElement>(".mode-btn"));
  const coverageEl = container.querySelector<HTMLElement>("#coverage-widget");

  if (
    !powerSlider ||
    !spinSlider ||
    !powerReadout ||
    !spinReadout ||
    !angleReadout ||
    !confidenceReadout ||
    !uncertaintyReadout ||
    !endOffsetReadout ||
    !warningList ||
    !resetButton ||
    !hint ||
    !bankToggle ||
    modeButtons.length === 0 ||
    !coverageEl
  ) {
    throw new Error("controls DOM failed to mount");
  }

  const previousWidget = widgetByContainer.get(container);
  if (previousWidget) previousWidget.dispose();
  const coverageWidget = createCoverageWidget(coverageEl);
  widgetByContainer.set(container, coverageWidget);

  bankToggle.checked = state.useBank;

  function syncSlidersFromShot(shot: Shot): void {
    powerSlider!.value = String(Math.round(shot.power * POWER_TO_SLIDER));
    spinSlider!.value = String(Math.round(shot.spinTop * SPIN_TO_SLIDER));
  }

  function syncModeButtons(): void {
    for (const btn of modeButtons) {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    }
  }

  function renderWarnings(codes: WarningCode[]): void {
    warningList!.innerHTML = "";
    for (const code of codes) {
      const li = document.createElement("li");
      li.className = "warning-item";
      li.textContent = WARNING_LABEL[code];
      warningList!.appendChild(li);
    }
  }

  function refresh(): void {
    syncModeButtons();
    bankToggle!.checked = state.useBank;
    const shot = state.shot;
    const hasShot = shot !== null;
    const inverseMode = state.mode === "inverse";

    powerSlider!.disabled = !hasShot || inverseMode;
    spinSlider!.disabled = !hasShot || inverseMode;
    resetButton!.disabled = !hasShot || inverseMode;
    container.classList.toggle("mode-inverse", inverseMode);

    const coverage = state.inverseUnreachable ? null : currentCoverageGeometry(state);
    coverageWidget.update(coverage?.cutAngle ?? null, coverage?.direction ?? 1);

    if (!shot) {
      powerReadout!.textContent = "--";
      spinReadout!.textContent = "--";
      angleReadout!.textContent = "--";
      confidenceReadout!.textContent = "--";
      confidenceReadout!.className = "badge";
      uncertaintyReadout!.textContent = "--";
      endOffsetReadout!.textContent = "--";
      hint!.textContent = hintFor(state, false);
      renderWarnings(computeWarnings(state));
      return;
    }

    syncSlidersFromShot(shot);
    powerReadout!.textContent = `${Math.round(shot.power * 100)}%`;
    spinReadout!.textContent = formatSpin(shot.spinTop);
    angleReadout!.textContent = `${formatDegrees(shot.angle)}°`;
    confidenceReadout!.textContent = confidenceLabel(shot.confidence);
    confidenceReadout!.className = `badge badge-${shot.confidence}`;
    uncertaintyReadout!.textContent = `±${uncertaintyCm(shot.confidence)} cm`;
    endOffsetReadout!.textContent =
      state.inverseDistanceM === null
        ? "--"
        : `${(state.inverseDistanceM * 100).toFixed(1)} cm`;
    hint!.textContent = hintFor(state, true);
    renderWarnings(computeWarnings(state));
  }

  function setSolving(solving: boolean): void {
    container.classList.toggle("solving", solving);
  }

  function recomputeShotConfidence(): void {
    const shot = state.shot;
    if (!shot) return;
    const cutAngle = currentCutAngle(state);
    if (cutAngle === null) return;
    shot.confidence = computeConfidence(cutAngle, shot.spinTop, state.useBank).level;
  }

  powerSlider.addEventListener("input", () => {
    if (!state.shot || state.mode === "inverse") return;
    state.shot.power = clamp01(Number(powerSlider.value) / POWER_TO_SLIDER);
    recomputeShotConfidence();
    powerReadout!.textContent = `${Math.round(state.shot.power * 100)}%`;
    refresh();
    cb.onShotChange();
  });

  spinSlider.addEventListener("input", () => {
    if (!state.shot || state.mode === "inverse") return;
    state.shot.spinTop = clampSigned(Number(spinSlider.value) / SPIN_TO_SLIDER);
    recomputeShotConfidence();
    spinReadout!.textContent = formatSpin(state.shot.spinTop);
    refresh();
    cb.onShotChange();
  });

  resetButton.addEventListener("click", () => {
    if (state.mode === "inverse") return;
    if (state.scene.selectedPocket === null) return;
    const suggested = solveDefaultShot(state.scene, state.scene.selectedPocket, state.useBank);
    if (!suggested) return;
    state.shot = suggested;
    refresh();
    cb.onShotChange();
  });

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      const next = btn.dataset.mode as AppMode | undefined;
      if (!next || next === state.mode) return;
      cb.onModeChange(next);
    });
  }

  bankToggle.addEventListener("change", () => {
    cb.onBankToggle(bankToggle.checked);
  });

  refresh();
  return { refresh, setSolving };
}

type CoverageGeometry = {
  cutAngle: number;
  direction: number;
};

// Cut angle and visual side for the current pocket (direct or bank). Returns null
// if no pocket is selected or the geometry is invalid.
function currentCoverageGeometry(state: AppState): CoverageGeometry | null {
  const pocketIdx = state.scene.selectedPocket;
  if (pocketIdx === null) return null;
  const pocket = POCKET_POSITIONS[pocketIdx];
  if (!pocket) return null;
  if (state.useBank) {
    const bank = selectBestBank(
      state.scene.cueBall.pos,
      state.scene.objectBall.pos,
      pocket,
      state.scene.cueBall.radius,
    );
    return bank
      ? {
          cutAngle: bank.cutAngle,
          direction: coverageDirectionForSignedCut(
            state.scene.cueBall.pos,
            bank.ghost,
            state.scene.objectBall.pos,
            bank.virtualPocket,
          ),
        }
      : null;
  }
  const gb = computeGhostBall(
    state.scene.cueBall.pos,
    state.scene.objectBall.pos,
    pocket,
    state.scene.cueBall.radius,
  );
  return gb.valid
    ? {
        cutAngle: gb.cutAngle,
        direction: coverageDirectionForSignedCut(
          state.scene.cueBall.pos,
          gb.ghost,
          state.scene.objectBall.pos,
          pocket,
        ),
      }
    : null;
}

// Cut angle for the current pocket (direct or bank). Returns null if no pocket
// is selected or the geometry is invalid — callers should leave confidence alone
// in that case rather than guess.
function currentCutAngle(state: AppState): number | null {
  return currentCoverageGeometry(state)?.cutAngle ?? null;
}

// Widget side follows the signed cut: cue path on one side of the object path
// moves the ghost overlap right, the other side moves it left.
export function coverageDirectionForSignedCut(
  cue: Vec2,
  ghost: Vec2,
  object: Vec2,
  target: Vec2,
): number {
  const cueToGhost = sub(ghost, cue);
  const objectToTarget = sub(target, object);
  if (length(cueToGhost) < 1e-9 || length(objectToTarget) < 1e-9) return 1;
  const signedCut = angleBetween(cueToGhost, objectToTarget);
  if (Math.abs(signedCut) < 1e-9) return 1;
  return signedCut > 0 ? 1 : -1;
}

function computeWarnings(state: AppState): WarningCode[] {
  const codes: WarningCode[] = [];
  const pocketIdx = state.scene.selectedPocket;
  if (pocketIdx === null) return codes;
  const pocket = POCKET_POSITIONS[pocketIdx];
  if (!pocket) return codes;

  if (state.useBank) {
    const bank = selectBestBank(
      state.scene.cueBall.pos,
      state.scene.objectBall.pos,
      pocket,
      state.scene.cueBall.radius,
    );
    if (!bank) codes.push("no-bank");
  } else {
    const gb = computeGhostBall(
      state.scene.cueBall.pos,
      state.scene.objectBall.pos,
      pocket,
      state.scene.cueBall.radius,
    );
    if (!gb.valid) {
      codes.push(ghostInsideTable(gb.ghost) ? "path-blocked" : "ghost-outside");
    }
  }

  const shot = state.shot;
  if (
    shot &&
    shot.power < LOW_POWER_THRESHOLD &&
    distance(state.scene.cueBall.pos, pocket) > LOW_POWER_MIN_DISTANCE_M
  ) {
    codes.push("low-power");
  }
  return codes;
}

function ghostInsideTable(p: { x: number; y: number }): boolean {
  const r = BALL_RADIUS;
  return (
    p.x >= r && p.x <= TABLE_WIDTH - r && p.y >= r && p.y <= TABLE_HEIGHT - r
  );
}

function hintFor(state: AppState, hasShot: boolean): string {
  if (state.mode === "inverse") {
    if (state.scene.selectedPocket === null) return "Chọn một lỗ, rồi bấm vào vị trí muốn bi cái dừng.";
    if (state.solving) return "Đang tính cặp (lực, xoáy) tốt nhất cho điểm đích…";
    if (state.useBank && !hasShot && state.scene.targetPoint !== null)
      return "Không có đường băng hợp lệ tới lỗ đó — thử băng khác hoặc lỗ khác.";
    if (!hasShot) return "Bấm vào bất kỳ vị trí nào trên bàn để đặt điểm đích cho bi cái.";
    if (state.inverseUnreachable) return "Điểm đích nằm ngoài vùng đến được — đang hiển thị điểm gần nhất có thể đến.";
    return "Bấm vào bất kỳ vị trí nào trên bàn để chọn điểm đích mới.";
  }
  if (state.scene.selectedPocket === null) return "Kéo bi và bấm vào một lỗ để tính cú đánh.";
  if (state.useBank && !hasShot) return "Không có đường băng hợp lệ tới lỗ đó — thử lỗ khác.";
  return hasShot ? "Tinh chỉnh lực & xoáy, hoặc đặt lại theo gợi ý." : "Không có đường đi hợp lệ tới lỗ đó — thử lỗ khác.";
}

function clamp01(v: number): number {
  if (Number.isNaN(v)) return DEFAULT_POWER;
  return Math.min(1, Math.max(0, v));
}

function clampSigned(v: number): number {
  if (Number.isNaN(v)) return DEFAULT_SPIN_TOP;
  return Math.min(1, Math.max(-1, v));
}

function formatSpin(s: number): string {
  if (Math.abs(s) < 0.01) return "bằng";
  const label = s > 0 ? "lên" : "lùi";
  return `${s.toFixed(2)} (${label})`;
}

function formatDegrees(rad: number): string {
  let deg = (rad * 180) / Math.PI;
  if (deg > 180) deg -= 360;
  if (deg < -180) deg += 360;
  return deg.toFixed(1);
}
