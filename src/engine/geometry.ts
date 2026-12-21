import type { Surface, Treatment } from "../data/materials";

export type Vec = readonly [number, number, number];
export const faces = ["front", "back", "left", "right", "floor", "ceiling"] as const;
export type Face = (typeof faces)[number];
export type Wall = Exclude<Face, "floor" | "ceiling">;
// Local u,v are y,z on x walls, x,z on y walls, x,y on horizontal faces.
export type Rect = readonly [u0: number, v0: number, u1: number, v1: number];
export interface Opening {
  face: Wall;
  kind: "window" | "board" | "door";
  rect: Rect;
  surface?: Surface;
}
export interface Room {
  size: Vec;
  surfaces?: Partial<Record<Face, Surface>>;
  openings?: readonly Opening[];
  grid?: { ceiling: [number, number]; side: number; back: number; front: number };
  baseboard?: number;
  frontStripStart?: number;
}
export interface Zone {
  id: number;
  face: Face;
  kind: Opening["kind"] | "wall" | "ceiling" | "fixed";
  surface: Surface;
  parts: Rect[];
  area: number;
  allowed: readonly Treatment[];
}
export interface Geometry {
  size: Vec;
  zones: Zone[];
  at: (face: Face, u: number, v: number) => number;
}

const panels: Treatment[] = ["none", "pet_felt_12mm", "pet_felt_24mm", "diy_mineral_wool_50mm"];
const area = ([a, b, c, d]: Rect) => (c - a) * (d - b);
const valid = ([a, b, c, d]: Rect) => a < c && b < d;
function intersection(a: Rect, b: Rect): Rect {
  return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
}

// Keep the pieces under one decision ID even when a window cuts through a zone.
function subtract(r: Rect, hole: Rect): Rect[] {
  const cut = intersection(r, hole);
  if (!valid(cut)) return [r];
  const [a, b, c, d] = r,
    [u, v, w, h] = cut;
  const pieces: Rect[] = [
    [a, b, u, d],
    [w, b, c, d],
    [u, b, w, v],
    [u, h, w, d],
  ];
  return pieces.filter(valid);
}

export function geometry(room: Room): Geometry {
  const [x, y, z] = room.size;
  const low = room.baseboard ?? 0.7;
  const front = room.frontStripStart ?? z * 0.72;
  if (
    !room.size.every((n) => Number.isFinite(n) && n > 0) ||
    !(low >= 0 && low < z && front >= 0 && front <= z)
  )
    throw new RangeError("Invalid room dimensions or wall heights");
  // In smaller classrooms, shift decisions from ceiling blocks to wall strips.
  const blocks = (n: number) => Math.max(1, Math.min(4, Math.floor(n / 1.2)));
  const extra = Math.ceil(Math.max(0, 9 - blocks(x) * blocks(y)) / 3);
  const grid = room.grid ?? { ceiling: [4, 4], side: 4 + extra, back: 4 + extra, front: 3 };
  if (
    ![...grid.ceiling, grid.side, grid.back, grid.front].every(
      (n) => Number.isInteger(n) && n > 0 && n <= 40,
    )
  )
    throw new RangeError("Invalid grid");
  const zones: Zone[] = [];
  const byFace = new Map<Face, Zone[]>();
  for (const face of faces) {
    const horizontal = face === "ceiling" || face === "floor";
    const width = face === "front" || face === "back" ? y : x;
    const height = horizontal ? y : z;
    const surface = room.surfaces?.[face] ?? "concrete";
    const local: Zone[] = [];
    byFace.set(face, local);
    function add(kind: Zone["kind"], parts: Rect[], allowed: Treatment[], base = surface) {
      if (!parts.length) return;
      const zone = {
        id: zones.length,
        face,
        kind,
        surface: base,
        parts,
        allowed,
        area: parts.reduce((sum, r) => sum + area(r), 0),
      };
      zones.push(zone);
      local.push(zone);
    }
    const holes: Rect[] = [];
    for (const opening of room.openings ?? []) {
      if (opening.face !== face) continue;
      const { rect, kind } = opening;
      if (
        !valid(rect) ||
        rect[0] < 0 ||
        rect[1] < 0 ||
        rect[2] > width ||
        rect[3] > height ||
        holes.some((h) => valid(intersection(h, rect)))
      )
        throw new RangeError("Invalid or overlapping opening");
      holes.push(rect);
      const base =
        opening.surface ?? ({ window: "single", door: "woodDoor", board: "board" } as const)[kind];
      if (kind === "window" && rect[1] < low) {
        add(kind, [[rect[0], rect[1], rect[2], Math.min(low, rect[3])]], ["none"], base);
        if (rect[3] <= low) continue;
        add(kind, [[rect[0], low, rect[2], rect[3]]], ["none", "thick_curtain"], base);
      } else add(kind, [rect], kind === "window" ? ["none", "thick_curtain"] : ["none"], base);
    }
    const clip = (rect: Rect) =>
      holes.reduce<Rect[]>((rs, h) => rs.flatMap((r) => subtract(r, h)), [rect]);
    const bottom =
      face === "floor" ? height : horizontal ? 0 : face === "front" ? Math.max(front, low) : low;
    if (bottom > 0) add("fixed", clip([0, 0, width, bottom]), ["none"]);
    if (bottom === height) continue;
    const fit = (length: number, n: number) => Math.max(1, Math.min(n, Math.floor(length / 1.2)));
    const cols = horizontal
      ? fit(x, grid.ceiling[0])
      : face === "front"
        ? grid.front
        : face === "back"
          ? grid.back
          : grid.side;
    const rows = horizontal ? fit(y, grid.ceiling[1]) : 1;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const parts = clip([
          (width * i) / cols,
          bottom + ((height - bottom) * j) / rows,
          i + 1 === cols ? width : (width * (i + 1)) / cols,
          j + 1 === rows ? height : bottom + ((height - bottom) * (j + 1)) / rows,
        ]);
        add(
          horizontal ? "ceiling" : "wall",
          parts,
          horizontal ? [...panels, "ceiling_cloud"] : panels,
        );
      }
  }
  const count = zones.filter((z) => z.allowed.length > 1).length;
  if (count < 24 || count > 40) throw new RangeError("Adjust grid to give 24–40 treatment zones");
  return {
    size: room.size,
    zones,
    at(face, u, v) {
      // Opening first, then locked bands, then row order breaks exact edge ties.
      for (const zone of byFace.get(face)!)
        for (const [a, b, c, d] of zone.parts)
          if (u >= a && u <= c && v >= b && v <= d) return zone.id;
      throw new RangeError("Hit outside face");
    },
  };
}
