import { it, expect } from "vitest";
import { geometry, type Vec } from "../src/engine/geometry";
import { fold, unfold, trace, speed } from "../src/engine/paths";

const g = geometry({ size: [9, 6.5, 3.2] });
const s: Vec = [1, 2, 1.5],
  r: Vec = [7, 3, 1.2];
it("folds negatives, boundaries and multiple periods", () => {
  expect([-19, -18, -10, -9, -1, 0, 9, 10, 18, 37].map((v) => fold(v, 9))).toEqual([
    1, 0, 8, 9, 1, 0, 9, 8, 0, 1,
  ]);
});
it("uses crossing parity and folds off-axis coordinates in traversal order", () => {
  const ids = trace(g, [1, 2, 1], [-11, 10, 1]);
  expect(ids).toEqual([
    g.at("front", 2 + 8 / 12, 1),
    g.at("right", 5.75, 1),
    g.at("back", 13 - (2 + 80 / 12), 1),
  ]);
});
it("separates direct sound, finds six first reflections and matches brute force lattice count", () => {
  const p = unfold(g, s, r);
  expect(p.direct).toBeCloseTo(Math.hypot(6, 1, 0.3));
  const first = Array.from(p.dist).filter((_, i) => p.offsets[i + 1] - p.offsets[i] === 1);
  expect(first).toHaveLength(6);
  expect(first).toContainEqual(expect.closeTo(Math.hypot(8, 1, 0.3), 10));
  let count = 0;
  const axis = (i: number) =>
    Array.from({ length: 21 }, (_, k) => k - 10).flatMap((n) =>
      [1, -1].map((sign) => 2 * n * g.size[i] + sign * s[i] - r[i]),
    );
  for (const x of axis(0))
    for (const y of axis(1))
      for (const z of axis(2)) if (Math.hypot(x, y, z) <= speed * 0.08) count++;
  expect(p.dist.length).toBe(count - 1);
  expect(Math.max(...p.tArr)).toBeLessThanOrEqual(0.08);
  expect(p.offsets[p.dist.length]).toBe(p.hitZoneIds.length);
});
it("reverses directivity for the front wall image", () => {
  const p = unfold(g, s, r),
    q = unfold(g, s, r, [-1, 0, 0]);
  expect(p.directGain).toBeGreaterThan(q.directGain);
  const i = p.dist.findIndex(
    (_, i) =>
      p.offsets[i + 1] - p.offsets[i] === 1 && g.zones[p.hitZoneIds[p.offsets[i]]].face === "front",
  );
  expect(q.dirGain[i]).toBeGreaterThan(p.dirGain[i]);
});
