// Called from Python with a JSON request on stdin. No writes to the app.
import { readFileSync } from "node:fs";
import { root } from "./engine_root.mjs";
import { fixture } from "./export_engine.mjs";

const { geometry } = await import(new URL("engine/geometry.ts", root));
const { unfold } = await import(new URL("engine/paths.ts", root));
const { prepare, screen, decay } = await import(new URL("engine/acoustics.ts", root));
const { optimize } = await import(new URL("engine/optimizer.ts", root));
const { analyze } = await import(new URL("engine/analysis.ts", root));
const { speechBands } = await import(new URL("data/materials.ts", root));
const cfg = JSON.parse(readFileSync(0, "utf8"));
const { room_m: size, source_m: teacher, receiver_m: mic, students } = cfg;
const scenario = { clothing: "light", background: "normal" };
const request = {
  room: { size }, teacher, seats: [{ position: mic, aisle: true }], students: [{}],
  scenario, mode: "lecture", budget: 0, seed: 2026,
};

function probe(dims, src, seat, surfaces = {}, count = 0, clothing = "light") {
  const g = geometry({ size: dims, surfaces });
  const zones = g.zones.filter(z => z.allowed.length > 1);
  const widths = zones.flatMap(z => z.parts.map(([u, v, x, y]) => Math.min(x-u, y-v)));
  const m = prepare(g, { ...scenario, students: count, clothing });
  const field = m.field();
  const r = m.compile(unfold(g, src, seat), seat);
  return {
    size: dims, students: count, clothing, zoneCount: zones.length,
    minSpan: Math.min(...widths), area: g.zones.reduce((a,z) => a+z.area,0),
    truncated: r.truncated, u50: r.u50(field), ap: field.tails.map(t => t.ap),
  };
}

function parity() {
  const cases = {
    empty: probe(size, teacher, mic),
    light: probe(size, teacher, mic, {}, students),
    winter: probe(size, teacher, mic, {}, students, "winter"),
    glass: probe(size, teacher, mic, { left: "single" }),
    tiny: probe([3, 2.8, 2.5], [.5, 1, 1.5], [2.5, 2, 1.2]),
    gym: probe([32, 19, 8], [2, 9, 1.5], [25, 11, 1.2]),
  };
  const budgets = [0, 1000000].map(budget => {
    const result = optimize({ ...request, budget });
    const row = result.benchmarks.find(b => b.name === "roomtune");
    return { budget, cost: result.cost, zones: Object.keys(result.plan).length,
      score: row.score.mean, truncated: result.truncated };
  });
  return { cases, budgets, tail: decay(size, [.05,.05,.35]),
    fixture: cases.empty.truncated ? null : fixture(cfg, "live TypeScript") };
}

function sweep() {
  const g = geometry({ size });
  const paths = unfold(g, teacher, mic);
  const ceiling = g.zones.filter(z => z.kind === "ceiling");
  const plan = Object.fromEntries(ceiling.filter((_, i) => i % 2 === 0)
    .map(z => [z.id, "pet_felt_12mm"]));
  const nominal = { ...scenario, students };
  const envelope = screen(g, paths, mic, nominal, plan);
  // analyze() needs the roster length and the selected seat, no seat assignment.
  const input = { ...request, students: Array.from({ length: students }, () => ({})) };
  const analysis = analyze({ input, index: 0, plan })[1];
  if (analysis.truncated || envelope.truncated) throw Error("Incomplete 50 ms window");
  const band = speechBands.indexOf(1000);
  if (band < 0) throw Error("Missing 1 kHz band");
  function ranges(r) { return { rt60_s: r.bands[band].ap, u50_db: r.u50 }; }
  const draws = cfg.draws.map(({ alphaScale, students, clothing, noiseOffset, air,
                                scattering, offset, angle }) => {
    const source = teacher.map((v,i) => Math.max(.001, Math.min(size[i]-.001, v+offset[i])));
    const sample = unfold(g, source, mic, [Math.cos(angle), Math.sin(angle), 0]);
    // Paired control: use only the unknowns varied by optimizer.scenarios().
    const control = prepare(g, { ...scenario, students, alphaScale, noiseOffset });
    const native = control.field(plan);
    const m = prepare(g, { ...scenario, students, clothing, alphaScale, noiseOffset, air });
    const f = m.field(plan);
    // The selected materials stay inside both the app and validation limits.
    for (const reflection of f.reflection) {
      if (!(reflection >= .01 && reflection <= .99)) throw Error("Absorption outside [0.01, 0.99]");
    }
    const r = m.compile(sample, mic);
    if (r.truncated) throw Error("Sample outside 50 ms window");
    // Stress case only: retain (1-s) of specular energy at every hit, leaving
    // direct energy and the native diffuse tail unchanged. No scattered returns.
    const dirGain = sample.dirGain.map((gain, i) =>
      gain * (1-scattering) ** (sample.offsets[i+1]-sample.offsets[i]));
    const stressed = m.compile({ ...sample, dirGain }, mic);
    return [f.tails[band].ap, r.u50(f), stressed.u50(f),
      native.tails[band].ap, control.compile(sample, mic).u50(native)];
  });
  return { screen: ranges(envelope), analyze: ranges(analysis), plan, draws };
}

const result = process.argv[3] === "parity" ? parity() : sweep();
process.stdout.write(JSON.stringify(result, (_, value) => {
  if (typeof value === "number" && !Number.isFinite(value)) throw Error("Non-finite engine output");
  return value;
}));
