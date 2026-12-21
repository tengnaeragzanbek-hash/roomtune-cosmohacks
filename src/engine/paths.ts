import { faces, type Geometry, type Vec } from "./geometry";

export const speed = 343;
export const cutoff = 0.08;

export function fold(value: number, length: number) {
  const period = 2 * length;
  const m = ((value % period) + period) % period;
  return m <= length ? m : period - m;
}

// Walk receiver -> image. At exact corners both perpendicular faces reflect.
export function trace(g: Geometry, receiver: Vec, image: Vec) {
  const hits: { t: number; id: number }[] = [];
  for (let a = 0; a < 3; a++) {
    const length = g.size[a],
      r = receiver[a],
      end = image[a];
    const u = a === 0 ? 1 : 0,
      v = a === 2 ? 1 : 2;
    const coordinate = (axis: number, t: number) =>
      fold(receiver[axis] + t * (image[axis] - receiver[axis]), g.size[axis]);
    for (let k = Math.floor(Math.min(r, end) / length) + 1; k < Math.max(r, end) / length; k++) {
      const t = (k * length - r) / (end - r);
      const wall = faces[2 * a + Math.abs(k % 2)];
      hits.push({ t, id: g.at(wall, coordinate(u, t), coordinate(v, t)) });
    }
  }
  return hits.sort((a, b) => a.t - b.t).map((hit) => hit.id);
}

export interface Paths {
  direct: number; // distance in metres, excluded from reflection arrays
  directGain: number;
  dist: Float64Array;
  tArr: Float64Array;
  dirGain: Float64Array;
  offsets: Uint32Array;
  hitZoneIds: Uint32Array;
}

// Allen & Berkley (1979). Bound each integer range by the receiver's
// cutoff sphere. Mirror the launch direction back to the physical source.
export function unfold(
  g: Geometry,
  source: Vec,
  receiver: Vec,
  facing: Vec = [1, 0, 0],
  directionality = 0.25,
): Paths {
  for (const p of [source, receiver])
    if (!p.every((n, i) => n > 0 && n < g.size[i]))
      throw new RangeError("Point must be inside room");
  const norm = Math.hypot(...facing);
  if (!(norm > 0 && Number.isFinite(norm) && directionality >= 0 && directionality <= 1))
    throw new RangeError("Invalid directivity");
  const direct = Math.hypot(...source.map((s, i) => s - receiver[i]));
  if (direct === 0) throw new RangeError("Source coincides with seat");
  const gain = (cos: number) => 1 - directionality * (1 - Math.max(0, cos));
  const directGain = gain(
    source.reduce((sum, s, i) => sum + (receiver[i] - s) * facing[i], 0) / (direct * norm),
  );
  const radius = speed * cutoff;
  const axes = source.map((s, i) => {
    const span = 2 * g.size[i],
      r = receiver[i];
    const images: { value: number; delta: number; projection: number }[] = [];
    for (const sign of [1, -1]) {
      const first = Math.ceil((r - radius - sign * s) / span);
      const last = Math.floor((r + radius - sign * s) / span);
      for (let n = first; n <= last; n++) {
        const value = span * n + sign * s;
        images.push({ value, delta: r - value, projection: sign * (r - value) * facing[i] });
      }
    }
    return images;
  });
  const dist: number[] = [],
    dirGain: number[] = [],
    offsets = [0],
    ids: number[] = [];
  for (const x of axes[0])
    for (const y of axes[1])
      for (const z of axes[2]) {
        if (x.value === source[0] && y.value === source[1] && z.value === source[2]) continue;
        const d = Math.hypot(x.delta, y.delta, z.delta);
        if (d > radius) continue;
        dist.push(d);
        dirGain.push(gain((x.projection + y.projection + z.projection) / (d * norm)));
        ids.push(...trace(g, receiver, [x.value, y.value, z.value]));
        offsets.push(ids.length);
      }
  return {
    direct,
    directGain,
    dist: new Float64Array(dist),
    tArr: Float64Array.from(dist, (d) => d / speed),
    dirGain: new Float64Array(dirGain),
    offsets: new Uint32Array(offsets),
    hitZoneIds: new Uint32Array(ids),
  };
}

export function pathList(g: Geometry, sources: readonly Vec[], seats: readonly Vec[]) {
  return sources.map((source) => seats.map((seat) => unfold(g, source, seat)));
}
