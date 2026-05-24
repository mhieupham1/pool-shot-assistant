import type { Shot } from "../types";

export type ConfidenceLevel = Shot["confidence"];

export type ConfidenceResult = {
  level: ConfidenceLevel;
  // Meters; drawn as the radius of the uncertainty ring around the cue endpoint.
  uncertaintyRadius: number;
};

const CUT_GREEN_MAX = Math.PI / 6; // 30°
const CUT_RED_MIN = Math.PI / 3; // 60°
const SPIN_HIGH_MIN = 0.5;

const UNCERTAINTY_M: Record<ConfidenceLevel, number> = {
  high: 0.07,
  medium: 0.15,
  low: 0.25,
};

// Heuristic uncertainty radii (meters) per confidence level. Exported so the
// canvas ring, sidebar readout, and Phase 8 calibration all read one source.
export const UNCERTAINTY_RADIUS_M: Readonly<Record<ConfidenceLevel, number>> =
  UNCERTAINTY_M;

// Heuristic confidence model. Calibrated against Phase 8 test scenes — not a
// physics-derived bound. cutAngle in radians (always treated as |cutAngle|).
export function computeConfidence(
  cutAngle: number,
  spinTop: number,
  isBank: boolean,
): ConfidenceResult {
  const cut = Math.abs(cutAngle);
  const highSpin = Math.abs(spinTop) >= SPIN_HIGH_MIN;

  let level: ConfidenceLevel;
  if (cut > CUT_RED_MIN || (isBank && highSpin)) {
    level = "low";
  } else if (cut >= CUT_GREEN_MAX || highSpin || isBank) {
    level = "medium";
  } else {
    level = "high";
  }

  return { level, uncertaintyRadius: UNCERTAINTY_M[level] };
}
