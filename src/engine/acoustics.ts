import {
  studentArea,
  surfaces,
  treatments,
  weights,
  type Band,
  type Treatment,
} from "../data/materials";
import { faces, type Geometry, type Vec } from "./geometry";
import { speed, cutoff, type Paths } from "./paths";

const bands = [0, 1, 2, 3] as const;
const clamp = (x: number) => Math.max(0.001, Math.min(0.95, x));
const power = (db: number) => 10 ** (db / 10);
const ratio = (a: number, b: number) => 10 * Math.log10(a / Math.max(1e-12, b));
const distance2 = (a: Vec, b: Vec) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// Axis means already include the occupied floor. Never add student area twice.
export function decay([x, y, z]: Vec, alpha: Vec, air = 0) {
  const volume = x * y * z,
    areas = [2 * y * z, 2 * x * z, 2 * x * y];
  const S = areas[0] + areas[1] + areas[2],
    K = 0.161 * volume,
    loss = 4 * air * volume;
  const mean = clamp(areas.reduce((sum, s, i) => sum + s * clamp(alpha[i]), 0) / S);
  const logs = alpha.map((a) => -Math.log1p(-clamp(a)));
  const ap = logs.reduce((t, l, i) => t * (K / (S * l + loss)) ** (areas[i] / S), 1);
  const roomConstant = K / ap / Math.max(0.05, 1 - mean);
  const diffuse = (16 * Math.PI) / roomConstant;
  return {
    mean,
    ap,
    sabine: K / (S * mean + loss),
    eyring: K / (-S * Math.log1p(-mean) + loss),
    fitzroy: (K / (S * S)) * logs.reduce((sum, l, i) => sum + areas[i] / l, 0),
    schroeder: 2000 * Math.sqrt(ap / volume),
    diffuse,
    late: diffuse * Math.exp((-13.8155 * 0.05) / ap),
  };
}

export const noiseLevels = { quiet: 35, normal: 42, openWindow: 52, group: 58 };
export type NoiseKind = "window" | "hvac" | "door";
export interface Noise {
  kind: NoiseKind;
  position: Vec;
  dbAt1m: number;
}
export interface Scenario {
  students: number;
  clothing: keyof typeof studentArea;
  background: keyof typeof noiseLevels;
  sources?: readonly Noise[];
  teacherDb?: number;
  alphaScale?: number;
  noiseOffset?: number;
  air?: readonly [number, number, number, number];
}
// Normalized illustrative shares of A-weighted power across four bands.
// Spectral shape and speech scoring weights serve different purposes.
export const shares = {
  speech: [0.4, 0.32, 0.2, 0.08],
  hvac: [0.55, 0.26, 0.13, 0.06],
  window: [0.48, 0.28, 0.16, 0.08],
  door: [0.35, 0.32, 0.23, 0.1],
};
export const backgroundShape = {
  quiet: "hvac",
  normal: "door",
  openWindow: "window",
  group: "speech",
} as const;
const modulations = [0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5];
export const stiLabel = "Scenario MTF-STI Estimate (uncalibrated)";

// Exponential decay MTF with additive noise. No masking or IEC corrections.
export function transmission(rt: number, snrDb: number) {
  let sum = 0;
  for (const f of modulations) {
    const m = 1 / Math.hypot(1, (2 * Math.PI * f * rt) / 13.8155) / (1 + power(-snrDb));
    sum += Math.max(0, Math.min(1, (ratio(m, 1 - m) + 15) / 30));
  }
  return sum / modulations.length;
}

// Facing -x with +z up puts anatomical left along -y.
// Simplified directional heuristic, not clinical audiometry.
export function earBonus(
  seat: Vec,
  teacher: Vec,
  ear: "left" | "right" | "both",
  enabled = true,
  angle = 0,
) {
  const dy = seat[1] - teacher[1];
  const horizontal = Math.hypot(teacher[0] - seat[0], dy);
  const radians = (angle * Math.PI) / 180;
  const lateral = dy * Math.cos(radians) - (seat[0] - teacher[0]) * Math.sin(radians);
  return !enabled || !horizontal || ear === "both"
    ? 0
    : ((ear === "left" ? 3 : -3) * lateral) / horizontal;
}

export type Plan = Readonly<Partial<Record<number, Treatment>>>;
export interface Field {
  reflection: Float64Array;
  tails: ReturnType<typeof decay>[];
}
const zeroAir = [0, 0, 0, 0] as const;

// Cache all geometry and scenario-dependent fixed losses outside placement loops.
export function prepare(g: Geometry, scenario: Scenario) {
  const { students, clothing, alphaScale = 1, air = zeroAir } = scenario;
  const [x, y, z] = g.size;
  if (
    !Number.isInteger(students) ||
    students < 0 ||
    !(alphaScale > 0 && Number.isFinite(alphaScale)) ||
    !air.every((a) => Number.isFinite(a) && a >= 0)
  )
    throw new RangeError("Invalid absorption scenario");
  const bare = new Float64Array(g.zones.length * 4);
  for (const zone of g.zones)
    for (const b of bands) {
      const occupancy = zone.face === "floor" ? (students * studentArea[clothing][b]) / (x * y) : 0;
      bare[4 * zone.id + b] = clamp(alphaScale * (surfaces[zone.surface].alpha[b + 2] + occupancy));
    }

  function field(plan: Plan = {}): Field {
    const reflection = new Float64Array(bare.length);
    const sums = new Float64Array(12);
    for (const key of Object.keys(plan))
      if (!g.zones[Number(key)] || String(Number(key)) !== key)
        throw new RangeError("Unknown zone");
    for (const zone of g.zones) {
      const material = plan[zone.id] ?? "none";
      if (!zone.allowed.includes(material)) throw new RangeError("Incompatible treatment");
      const spectrum = treatments[material].alpha;
      const axis = Math.floor(faces.indexOf(zone.face) / 2);
      for (const b of bands) {
        const index = zone.id * 4 + b;
        const alpha = spectrum ? clamp(alphaScale * spectrum[b + 2]) : bare[index];
        sums[4 * axis + b] += alpha * zone.area;
        reflection[index] = 1 - alpha;
      }
    }
    const tails = bands.map((b) =>
      decay(
        g.size,
        [sums[b] / (2 * y * z), sums[4 + b] / (2 * x * z), sums[8 + b] / (2 * x * y)],
        air[b],
      ),
    );
    return { reflection, tails };
  }

  function compile(paths: Paths, seat: Vec) {
    const n = paths.dist.length;
    const fixedBaseFactor = new Float64Array(4 * n);
    const offsets = new Uint32Array(n + 1),
      ids: number[] = [];
    const early: number[] = [];
    for (let i = 0; i < n; i++) {
      const d = paths.dist[i];
      if (paths.tArr[i] <= paths.direct / speed + 0.05) early.push(i);
      for (const b of bands)
        fixedBaseFactor[4 * i + b] = (paths.dirGain[i] / (d * d)) * Math.exp(-air[b] * d);
      for (let j = paths.offsets[i]; j < paths.offsets[i + 1]; j++) {
        const id = paths.hitZoneIds[j];
        if (g.zones[id].allowed.length > 1) ids.push(id);
        else for (const b of bands) fixedBaseFactor[4 * i + b] *= 1 - bare[4 * id + b];
      }
      offsets[i + 1] = ids.length;
    }
    const hitZoneIds = new Uint32Array(ids);
    const earlyIds = new Uint32Array(early);
    const direct = bands.map(
      (b) => (paths.directGain * Math.exp(-air[b] * paths.direct)) / paths.direct ** 2,
    );
    const speech = bands.map((b) => power(scenario.teacherDb ?? 63) * shares.speech[b]);
    const { background, noiseOffset = 0 } = scenario;
    const noise = bands.map((b) => {
      let local = 0;
      let floor =
        power(noiseLevels[background] + noiseOffset) * shares[backgroundShape[background]][b];
      for (const source of scenario.sources ?? []) {
        const p = power(source.dbAt1m + noiseOffset) * shares[source.kind][b];
        local += p;
        floor += p / Math.max(0.01, distance2(source.position, seat));
      }
      return { floor, local };
    });

    function intensity(i: number, b: Band, f: Field) {
      let value = fixedBaseFactor[4 * i + b];
      for (let j = offsets[i]; j < offsets[i + 1]; j++)
        value *= f.reflection[4 * hitZoneIds[j] + b];
      return value;
    }

    // Evaluate all four bands together with a single walk of each path.
    function earlyEnergy(f: Field) {
      const e = direct.slice();
      const R = f.reflection;
      for (let k = 0; k < earlyIds.length; k++) {
        const i = earlyIds[k],
          p = i * 4;
        let a = fixedBaseFactor[p],
          b = fixedBaseFactor[p + 1],
          c = fixedBaseFactor[p + 2],
          d = fixedBaseFactor[p + 3];
        for (let j = offsets[i]; j < offsets[i + 1]; j++) {
          const h = 4 * hitZoneIds[j];
          a *= R[h];
          b *= R[h + 1];
          c *= R[h + 2];
          d *= R[h + 3];
        }
        e[0] += a;
        e[1] += b;
        e[2] += c;
        e[3] += d;
      }
      return e;
    }

    // Avoid computing all 56 modulation transfers for every search move.
    // For peer speech use an omnidirectional direct path plus the diffuse
    // fraction before 50 ms. This avoids unfolding every seat pair per trial.
    function u50(f: Field, peerDistance?: number) {
      const early = peerDistance === undefined ? earlyEnergy(f) : undefined;
      let result = 0;
      for (const b of bands) {
        const t = f.tails[b];
        const useful = early
          ? early[b]
          : Math.exp(-air[b] * peerDistance!) / peerDistance! ** 2 + t.diffuse - t.late;
        result +=
          weights[b] *
          ratio(
            useful * speech[b],
            t.late * speech[b] + noise[b].floor + noise[b].local * t.diffuse,
          );
      }
      return result;
    }

    function evaluate(f: Field) {
      const e = earlyEnergy(f);
      const perBand = bands.map((b) => {
        const tail = f.tails[b];
        const E_direct = direct[b] * speech[b],
          E_early = e[b] * speech[b];
        const E_late = tail.late * speech[b];
        const E_noise = noise[b].floor + noise[b].local * tail.diffuse;
        const snr = ratio(E_early + E_late, E_noise);
        return {
          E_direct,
          E_early,
          E_late,
          E_noise,
          snr,
          c50: ratio(E_early, E_late),
          drr: ratio(E_direct, E_early - E_direct + E_late),
          u50: ratio(E_early, E_late + E_noise),
          sti: transmission(tail.ap, snr),
        };
      });
      const weighted = (key: "c50" | "drr" | "u50" | "sti") =>
        bands.reduce<number>((sum, b) => sum + weights[b] * perBand[b][key], 0);
      return {
        perBand,
        c50: weighted("c50"),
        drr: weighted("drr"),
        u50: weighted("u50"),
        sti: weighted("sti"),
      };
    }
    return {
      evaluate,
      u50,
      intensity,
      fixedBaseFactor,
      hitZoneIds,
      offsets,
      truncated: paths.direct / speed + 0.05 > cutoff,
    };
  }
  return { field, compile };
}

// Deterministic screening envelope, not a statistical confidence interval.
// Sample ±20% absorption, 80–100% attendance and ±3 dB background/local noise.
export function screen(g: Geometry, paths: Paths, seat: Vec, scenario: Scenario, plan: Plan = {}) {
  type Receiver = ReturnType<ReturnType<typeof prepare>["compile"]>;
  type Sample = ReturnType<Receiver["evaluate"]> & Pick<Field, "tails"> & { truncated: boolean };
  const samples: Sample[] = [];
  for (const scale of [0.8, 1, 1.2])
    for (const students of new Set([scenario.students, Math.floor(0.8 * scenario.students)]))
      for (const offset of [-3, 0, 3]) {
        const model = prepare(g, {
          ...scenario,
          students,
          alphaScale: (scenario.alphaScale ?? 1) * scale,
          noiseOffset: (scenario.noiseOffset ?? 0) + offset,
        });
        const field = model.field(plan);
        const receiver = model.compile(paths, seat);
        samples.push({
          ...receiver.evaluate(field),
          tails: field.tails,
          truncated: receiver.truncated,
        });
      }
  function range(read: (s: Sample) => number) {
    const values = samples.map(read);
    return [Math.min(...values), Math.max(...values)] as const;
  }
  return {
    truncated: samples[0].truncated,
    c50: range((s) => s.c50),
    drr: range((s) => s.drr),
    u50: range((s) => s.u50),
    sti: range((s) => s.sti),
    bands: bands.map((b) => ({
      ap: range((s) => s.tails[b].ap),
      sabine: range((s) => s.tails[b].sabine),
      eyring: range((s) => s.tails[b].eyring),
      fitzroy: range((s) => s.tails[b].fitzroy),
      schroeder: range((s) => s.tails[b].schroeder),
      c50: range((s) => s.perBand[b].c50),
      drr: range((s) => s.perBand[b].drr),
      u50: range((s) => s.perBand[b].u50),
      sti: range((s) => s.perBand[b].sti),
    })),
  };
}
