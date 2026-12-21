import type { Vec } from "../engine/geometry";
export type Point = [number, number];
export type Item = {
  at: Point;
  angle: number;
  kind: "desk" | "chair" | "table" | "lectern" | "standing";
  aisle: boolean;
};
export type Layout = { outline: Point[]; teacher: Item; seats: Item[] };
export function rectangle([x, y]: Vec): Point[] {
  return [
    [0, 0],
    [x, 0],
    [x, y],
    [0, y],
  ];
}
export function area(points: Point[]) {
  return (
    points.reduce((sum, [x, y], i) => {
      const [a, b] = points[(i + 1) % points.length];
      return sum + x * b - y * a;
    }, 0) / 2
  );
}
export function isBox(layout: Layout | undefined, size: Vec) {
  if (!layout) return true;
  const [x, y] = size;
  return Math.abs(area(layout.outline) - x * y) < 1e-6;
}
const cross = ([x, y]: Point, [u, v]: Point, [a, b]: Point) =>
  (u - x) * (b - y) - (v - y) * (a - x);
function intersects(a: Point, b: Point, c: Point, d: Point) {
  for (const k of [0, 1])
    if (Math.max(a[k], b[k]) < Math.min(c[k], d[k]) || Math.max(c[k], d[k]) < Math.min(a[k], b[k]))
      return false;
  return cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;
}
export function validOutline(points: Point[]) {
  const n = points.length;
  if (n < 3 || area(points) < 2) return false;
  for (let i = 0; i < n; i++) {
    const a = points[i],
      b = points[(i + 1) % n],
      c = points[(i + 2) % n];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.2) return false;
    if (
      Math.abs(cross(a, b, c)) < 1e-8 &&
      (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]) > 0
    )
      return false;
    for (let j = i + 2; j < n; j++)
      if (!(i === 0 && j === n - 1) && intersects(a, b, points[j], points[(j + 1) % n]))
        return false;
  }
  return true;
}
function inside([x, y]: Point, points: Point[]) {
  let odd = false;
  points.forEach(([a, b], i) => {
    const [c, d] = points[(i + 1) % points.length];
    if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) odd = !odd;
  });
  return odd;
}
export function dimensions(item: Item, scale: Point): Point {
  switch (item.kind) {
    case "standing":
      return [0.38, 0.38];
    case "table":
      return [0.75, 1.3];
    case "lectern":
      return [0.72, 1.03];
    case "chair":
      return [0.48 * scale[0], 0.48 * scale[1]];
    default:
      return [1.08 * scale[0], 0.86 * scale[1]];
  }
}
export function furnitureScale(size: Vec, rows: number, cols: number): Point {
  return [Math.min(1, (size[0] - 1.75) / rows / 1.25), Math.min(1, size[1] / cols / 1.1)];
}
function corners(item: Item, scale: Point): Point[] {
  const [w, h] = dimensions(item, scale),
    t = (item.angle * Math.PI) / 180;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => [
    item.at[0] + (w * a * Math.cos(t) - h * b * Math.sin(t)) / 2,
    item.at[1] + (h * b * Math.cos(t) + w * a * Math.sin(t)) / 2,
  ]);
}
export function conflicts(layout: Layout, scale: Point) {
  const items = [layout.teacher, ...layout.seats],
    outside = new Set<number>(),
    overlap = new Set<number>();
  const boxes = items.map((item) => corners(item, scale)),
    walls = layout.outline;
  boxes.forEach((box, i) => {
    if (
      box.some(
        (a, k) =>
          !inside(a, walls) ||
          walls.some((v, j) => intersects(a, box[(k + 1) % 4], v, walls[(j + 1) % walls.length])),
      )
    )
      outside.add(i);
    for (let j = 0; j < i; j++) {
      // Separating axes for two rotated rectangular footprints. Touching is OK.
      const separated = [box, boxes[j]].some((poly) =>
        poly.some((a, k) => {
          const b = poly[(k + 1) % 4],
            project = (p: Point) => cross(a, b, p);
          return Math.max(...box.map(project)) <= Math.min(...boxes[j].map(project)) + 1e-7;
        }),
      );
      if (!separated) {
        overlap.add(i);
        overlap.add(j);
      }
    }
  });
  return { outside, overlap };
}
