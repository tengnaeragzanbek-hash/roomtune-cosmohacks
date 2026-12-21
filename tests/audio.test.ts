import { expect, it } from "vitest";
import { build, presets } from "../src/components/classroom";
import { energy, gains, impulse, pulses, tap, convolve } from "../src/engine/audio";
import { analyze } from "../src/engine/analysis";
import { geometry } from "../src/engine/geometry";
import { optimize } from "../src/engine/optimizer";
import { prepare } from "../src/engine/acoustics";
import { unfold, speed } from "../src/engine/paths";

const input = build(presets[0]),
  index = 10,
  seat = input.seats[index].position;
const g = geometry(input.room),
  zone = g.at("ceiling", 5, 3);
const plan = { [zone]: "ceiling_cloud" as const };

it("deposits fractional arrivals between samples", () => {
  const x = new Float32Array(5);
  tap(x, 2.25, 2);
  expect(Array.from(x)).toEqual([0, 0, 1.5, 0.5, 0]);
});
it("matches early and late energy in every band at device sample rates", () => {
  const paths = unfold(g, input.teacher, seat);
  const model = prepare(g, { ...input.scenario, students: input.students.length });
  const receiver = model.compile(paths, seat),
    field = model.field(plan);
  const metrics = receiver.evaluate(field);
  for (const rate of [44100, 48000]) {
    const r = impulse(input, index, plan, rate);
    expect(r.response.length).toBe(rate * 2);
    expect(energy(r.response, 0, Math.floor((paths.direct * rate) / speed))).toBe(0);
    r.perBand.forEach((x, b) => {
      const m = metrics.perBand[b];
      const reference = m.E_late / field.tails[b].late;
      expect(energy(x, 0, r.split)).toBeCloseTo(m.E_early / reference, 5);
      expect(energy(x, r.split)).toBeCloseTo(field.tails[b].late, 5);
      expect(energy(x, rate)).toBeLessThan(energy(x, r.split, rate));
    });
  }
});
it("uses repeatable tails, correct seat and treatment", () => {
  const a = impulse(input, index, {}, 24000),
    b = impulse(input, index, plan, 24000);
  expect(energy(a.response)).toBe(energy(impulse(input, index, {}, 24000).response));
  expect(a.split).not.toEqual(impulse(input, 0, {}, 24000).split);
  expect(energy(b.perBand[0], b.split)).toBeLessThan(energy(a.perBand[0], a.split));
});
it("keeps a shared true gain, equalizes RMS on demand and limits peaks", () => {
  const a = pulses(24000),
    b = a.map((v) => v * 0.3);
  expect(energy(a)).toBeGreaterThan(0);
  const raw = gains([a, b], false),
    matched = gains([a, b], true);
  expect(raw[0]).toEqual(raw[1]);
  expect(energy(a) * matched[0] ** 2).toBeCloseTo(energy(b) * matched[1] ** 2, 5);
  expect(a.every((v) => Math.abs(v * matched[0]) <= 0.650001)).toBe(true);
});
it("disables automatic convolution normalization before setting the buffer", () => {
  const events: string[] = [];
  const ctx = {
    createConvolver: () => ({
      set normalize(v: boolean) {
        events.push(String(v));
      },
      set buffer(_: AudioBuffer) {
        events.push("buffer");
      },
      connect() {},
    }),
    createBufferSource: () => ({
      connect: (n: ConvolverNode) => n,
      start() {
        events.push("start");
      },
    }),
  } as unknown as BaseAudioContext;
  convolve(ctx, {} as AudioBuffer, {} as AudioBuffer);
  expect(events).toEqual(["false", "buffer", "start"]);
});
it("matches optimizer held-out U50 ranges and orders sensitivity spans", () => {
  const small = build({ ...presets[0], rows: 2, cols: 2, count: 4 });
  const r = optimize(small),
    rows = analyze({ input: small, index: 1, plan: r.plan });
  for (const [i, row] of rows.entries()) {
    row.u50.forEach((v, j) =>
      expect(v).toBeCloseTo(r.benchmarks[i ? 4 : 0].seatU50[1].range[j], 12),
    );
    expect(row.bands.map((b) => b.hz)).toEqual([500, 1000, 2000, 4000]);
    expect(row.sti[0]).toBeGreaterThanOrEqual(0);
    expect(row.sti[1]).toBeLessThanOrEqual(1);
    const spans = row.tornado.map((t) => t.range[1] - t.range[0]);
    expect(spans).toEqual(spans.slice().sort((a, b) => b - a));
  }
});
