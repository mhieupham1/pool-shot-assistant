import type { Vec2 } from "../types";

// All units in meters (SI). Pixel conversion happens only in canvas-renderer.

// WPA 9-foot playing surface (rail-to-rail interior)
export const TABLE_WIDTH = 2.54;
export const TABLE_HEIGHT = 1.27;

// Standard pool ball: 57.15mm diameter
export const BALL_RADIUS = 0.028575;

// Corner pockets ~120mm diameter; mid-side slightly larger in real tables but unified here for v1
export const POCKET_RADIUS = 0.06;

// Pocket centers: 4 corners + 2 mid-side
export const POCKET_POSITIONS: readonly Vec2[] = [
  { x: 0, y: 0 },
  { x: TABLE_WIDTH / 2, y: 0 },
  { x: TABLE_WIDTH, y: 0 },
  { x: 0, y: TABLE_HEIGHT },
  { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT },
  { x: TABLE_WIDTH, y: TABLE_HEIGHT },
];

// Ball center inside this radius around a pocket → potted. Looser than POCKET_RADIUS - BALL_RADIUS
// so balls falling toward the lip still capture. Tuned in Phase 8.
export const POCKET_CAPTURE_RADIUS = 0.045;

// Velocity decay per step: v *= (1 - FRICTION_K_ROLL * dt * |v|). Tuned in Phase 8.
export const FRICTION_K_ROLL = 0.2;

// Cushion energy retained on bounce (0..1)
export const CUSHION_RESTITUTION = 0.7;

// Peak cue ball velocity at shot.power = 1.0. Real break shots reach ~10-12 m/s; capped at 8 m/s for v1.
export const MAX_VELOCITY = 8.0;

// Spin factor tuning constants (see spin-model.ts). Tuned in Phase 8.
export const K_DRAW = 0.6;
export const K_FOLLOW = 0.8;

// Forward-simulation step config
export const DT = 0.001; // 1ms integration step
export const MAX_SIM_TIME = 5.0; // halt after 5s of simulated motion
export const STOP_VELOCITY = 0.01; // ball considered stopped below this speed (m/s)
export const SAMPLE_INTERVAL = 0.02; // record a trajectory point every 20ms
