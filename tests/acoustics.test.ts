import { it, expect } from "vitest";
import {
  decay,
  earBonus,
  prepare,
  screen,
  transmission,
  type Scenario,
} from "../src/engine/acoustics";
import { geometry, type Vec } from "../src/engine/geometry";
import { speed, unfold } from "../src/engine/paths";

const size: Vec = [9, 6.5, 3.2];
const g = geometry({ size });
const seat: Vec = [7, 3, 1.2],
  teacher: Vec = [1, 2, 1.5];
const paths = unfold(g, teacher, seat, [1, 0, 0], 0);
const empty: Scenario = { students: 0, clothing: "winter", background: "normal" };
const model = prepare(g, empty);
const receiver = model.compile(paths, seat);

it("9.0 × 6.5 × 3.2 m ceiling-only trap, zero occupancy and air loss", () => {
  const t = decay(size, [0.05, 0.05, 0.35], 0);
  expect(t.eyring).toBeCloseTo(0.58, 2);
  expect(t.ap).toBeCloseTo(0.86, 2);
  expect(t.fitzroy).toBeCloseTo(1.42, 2);
  expect(t.sabine).toBeCloseTo((0.161 * 187.2) / (99.2 * 0.05 + 117 * 0.35), 10);
  expect(t.schroeder).toBeCloseTo(2000 * Math.sqrt(t.ap / 187.2));
});
it("agrees in a uniform room, clamps extremes and responds to air loss", () => {
  const t = model.field().tails[0];
  expect(t.eyring).toBeCloseTo(t.ap, 12);
  expect(t.fitzroy).toBeCloseTo(t.ap, 12);
  expect(decay(size, [0.05, 0.05, 0.05], 0.002).ap).toBeLessThan(t.ap);
  expect(decay(size, [0, 0, 0]).mean).toBeCloseTo(0.001);
  expect(decay(size, [1, 1, 1]).mean).toBeCloseTo(0.95);
});
it("counts occupied floor absorption once and clamps dense occupancy", () => {
  const full = prepare(g, { ...empty, students: 25 }).field();
  expect(full.tails[0].sabine).toBeCloseTo((0.161 * 187.2) / (216.2 * 0.05 + 25 * 0.35), 10);
  expect(full.tails[0].ap).toBeLessThan(
    prepare(g, { ...empty, students: 25, clothing: "light" }).field().tails[0].ap,
  );
  const floor = g.at("floor", 1, 1);
  expect(prepare(g, { ...empty, students: 500 }).field().reflection[4 * floor]).toBeCloseTo(0.05);
});
it("matches explicit uniform reflection products through 50 ms AFTER direct sound", () => {
  const f = model.field(),
    m = receiver.evaluate(f).perBand[0];
  let sum = 1 / paths.direct ** 2,
    extra = 0;
  paths.dist.forEach((d, i) => {
    const expected = 0.95 ** (paths.offsets[i + 1] - paths.offsets[i]) / d ** 2;
    expect(receiver.intensity(i, 0, f)).toBeCloseTo(expected, 12);
    if ((d - paths.direct) / speed <= 0.05) {
      sum += expected;
      if (d / speed > 0.05) extra++;
    }
  });
  expect(extra).toBeGreaterThan(0);
  expect(m.E_early).toBeCloseTo(sum * 10 ** 6.3 * 0.4, 6);
  const t = f.tails[0];
  expect(m.E_late).toBeCloseTo(
    ((10 ** 6.3 * 0.4 * 16 * Math.PI * (1 - t.mean) * t.ap) / (0.161 * 187.2)) *
      Math.exp(-0.690775 / t.ap),
    6,
  );
  expect(m.c50).toBeCloseTo(10 * Math.log10(m.E_early / m.E_late));
  expect(m.drr).toBeCloseTo(10 * Math.log10(m.E_direct / (m.E_early - m.E_direct + m.E_late)));
  expect(m.u50).toBeCloseTo(10 * Math.log10(m.E_early / (m.E_late + m.E_noise)));
});
it("reuses paths for new placements, preserving direct sound", () => {
  const ceiling = g.at("ceiling", 4, 2);
  const before = receiver.evaluate(model.field()).perBand[0];
  const after = receiver.evaluate(model.field({ [ceiling]: "ceiling_cloud" })).perBand[0];
  expect(after.E_direct).toBe(before.E_direct);
  expect(after.E_late).toBeLessThan(before.E_late);
  expect(after.E_early).toBeLessThan(before.E_early);
  expect(() => model.field({ [ceiling]: "thick_curtain" })).toThrow();
  expect(() => model.field({ 999: "none" })).toThrow();
});
it("local noise reduces U50 and proxy with proximity, leaving clarity unchanged", () => {
  function noisy(position: Vec) {
    const m = prepare(g, { ...empty, sources: [{ kind: "window", position, dbAt1m: 60 }] });
    return m.compile(paths, seat).evaluate(m.field());
  }
  const near = noisy([7, 2.5, 1.2]),
    far = noisy([1, 2.5, 1.2]);
  expect(near.u50).toBeLessThan(far.u50);
  expect(near.sti).toBeLessThan(far.sti);
  expect(near.c50).toBe(far.c50);
  expect(transmission(0.4, 20)).toBeGreaterThan(transmission(1, 20));
});
it("bounds the toggleable ear preference and respects left/right orientation", () => {
  const left: Vec = [7, 1, 1.2];
  expect(earBonus(seat, left, "left")).toBe(3);
  expect(earBonus(seat, left, "right")).toBe(-3);
  expect(earBonus(seat, left, "left", false)).toBe(0);
  expect(earBonus(seat, [1, 3, 1.5], "left")).toBe(0);
});
it("reports deterministic envelopes including nominal estimates", () => {
  const scenario = { ...empty, students: 25 };
  const ranges = screen(g, paths, seat, scenario);
  const m = prepare(g, scenario),
    nominal = m.compile(paths, seat).evaluate(m.field());
  for (const key of ["u50", "c50", "drr", "sti"] as const) {
    expect(ranges[key][0]).toBeLessThan(nominal[key]);
    expect(ranges[key][1]).toBeGreaterThan(nominal[key]);
  }
  expect(ranges.bands).toHaveLength(4);
  expect(ranges).toEqual(screen(g, paths, seat, scenario));
});
it("flags seats with an incomplete early window", () => {
  expect(receiver.truncated).toBe(false);
  const far: Vec = [8.95, 6.45, 1];
  expect(model.compile(unfold(g, [0.05, 0.05, 1], far), far).truncated).toBe(true);
});
