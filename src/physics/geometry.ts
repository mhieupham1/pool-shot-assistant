import type { Vec2 } from "../types";

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function length(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function normalize(v: Vec2): Vec2 {
  const len = length(v);
  // expected: normalize({3,4}) -> {0.6, 0.8}
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function perp(v: Vec2): Vec2 {
  // expected: perp({1,0}) -> {0,1}
  return { x: -v.y, y: v.x };
}

export function distance(a: Vec2, b: Vec2): number {
  return length(sub(a, b));
}

// Reflect a vector across a (unit) normal.
// r = v - 2*(v·n)*n
export function reflect(v: Vec2, normal: Vec2): Vec2 {
  // expected: reflect({1,-1}, {0,1}) -> {1,1}
  const n = normalize(normal);
  const d = dot(v, n);
  return sub(v, scale(n, 2 * d));
}

// Nearest intersection of segment p1->p2 with circle (center, r). Returns the
// intersection point closest to p1, or null if no intersection on segment.
export function lineCircleIntersect(
  p1: Vec2,
  p2: Vec2,
  center: Vec2,
  r: number,
): Vec2 | null {
  const d = sub(p2, p1);
  const f = sub(p1, center);
  const a = dot(d, d);
  if (a === 0) return null;
  const b = 2 * dot(f, d);
  const c = dot(f, f) - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  // expected: line through circle at origin r=1 from (-2,0) to (2,0) -> (-1,0)
  const candidates = [t1, t2].filter((t) => t >= 0 && t <= 1).sort((x, y) => x - y);
  const t = candidates[0];
  if (t === undefined) return null;
  return add(p1, scale(d, t));
}

// Bounded segment-segment intersection. Returns point or null.
export function lineLineIntersect(
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  p4: Vec2,
): Vec2 | null {
  const r = sub(p2, p1);
  const s = sub(p4, p3);
  const denom = r.x * s.y - r.y * s.x;
  if (denom === 0) return null; // parallel or collinear
  const qp = sub(p3, p1);
  const t = (qp.x * s.y - qp.y * s.x) / denom;
  const u = (qp.x * r.y - qp.y * r.x) / denom;
  // expected: (0,0)->(1,0) crosses (0.5,-1)->(0.5,1) at (0.5,0)
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return add(p1, scale(r, t));
}

// Signed angle in radians from v1 to v2, range (-π, π].
export function angleBetween(v1: Vec2, v2: Vec2): number {
  // expected: angleBetween({1,0},{0,1}) -> +π/2
  return Math.atan2(v1.x * v2.y - v1.y * v2.x, dot(v1, v2));
}
