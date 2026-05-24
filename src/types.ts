export type Vec2 = { x: number; y: number };

export type Ball = {
  pos: Vec2;
  radius: number;
};

export type Scene = {
  cueBall: Ball;
  objectBall: Ball;
  selectedPocket: number | null;
  targetPoint: Vec2 | null;
};

// v1: no spinSide — L/R english deferred to v2
export type Shot = {
  angle: number;
  power: number;
  spinTop: number;
  confidence: "high" | "medium" | "low";
};

export type Trajectory = {
  segments: Vec2[][];
};

export type Viewport = {
  canvasW: number;
  canvasH: number;
  mPerPx: number;
  offsetX: number;
  offsetY: number;
};

export type AppMode = "forward" | "inverse";

export type AppState = {
  scene: Scene;
  shot: Shot | null;
  mode: AppMode;
  reachableZone: Vec2[] | null;
  inverseEndpoint: Vec2 | null;
  inverseDistanceM: number | null;
  inverseUnreachable: boolean;
  solving: boolean;
  useBank: boolean;
  bankContact: Vec2 | null;
};
