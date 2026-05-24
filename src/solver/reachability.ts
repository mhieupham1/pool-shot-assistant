import type { Vec2 } from "../types";

// Andrew's monotone chain convex hull. O(n log n). Returns counter-clockwise
// polygon (closed, first vertex not repeated). Handles degenerate cases:
// returns the input itself when <3 distinct points exist.
export function computeReachableZone(endpoints: Vec2[]): Vec2[] {
  if (endpoints.length < 3) return endpoints.map((p) => ({ x: p.x, y: p.y }));

  const points = endpoints
    .map((p) => ({ x: p.x, y: p.y }))
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));

  // Strip near-duplicates so cross products stay well-conditioned.
  const dedup: Vec2[] = [];
  for (const p of points) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.abs(prev.x - p.x) > 1e-9 || Math.abs(prev.y - p.y) > 1e-9) {
      dedup.push(p);
    }
  }
  if (dedup.length < 3) return dedup;

  const cross = (o: Vec2, a: Vec2, b: Vec2): number =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Vec2[] = [];
  for (const p of dedup) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0
    ) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Vec2[] = [];
  for (let i = dedup.length - 1; i >= 0; i--) {
    const p = dedup[i]!;
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0
    ) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}
