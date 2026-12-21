import { prepare, type Plan, type Scenario } from "./acoustics";
import { geometry, type Vec } from "./geometry";
import { scenarios, type Request } from "./optimizer";
import { unfold } from "./paths";
import { facing } from "./audio";
import { speechBands } from "../data/materials";

export type AnalysisJob = { input: Request; index: number; plan?: Plan };
export function analyze({ input, index, plan }: AnalysisJob) {
  const g = geometry(input.room),
    seat = input.seats[index].position;
  const plans: Plan[] = plan ? [{}, plan] : [{}];
  const rows = scenarios(input, !!plan).map(({ teacher, scenario, facing }) => {
    const model = prepare(g, scenario);
    const receiver = model.compile(unfold(g, teacher, seat, facing), seat);
    return plans.map((layout) => {
      const field = model.field(layout);
      return { ...receiver.evaluate(field), tails: field.tails, truncated: receiver.truncated };
    });
  });
  const nominal = { ...input.scenario, students: input.students.length };
  const basePaths = unfold(g, input.teacher, seat, facing(input));
  function evaluate(patch: Partial<Scenario>, teacher?: Vec) {
    const model = prepare(g, { ...nominal, ...patch });
    const receiver = model.compile(
      teacher ? unfold(g, teacher, seat, facing(input)) : basePaths,
      seat,
    );
    return plans.map((layout) => receiver.u50(model.field(layout)));
  }
  const base = evaluate({});
  const local = nominal.sources?.some((s) => s.kind === "window");
  const windowNoise = (delta: number) =>
    evaluate(
      local
        ? {
            sources: nominal.sources?.map((s) =>
              s.kind === "window" ? { ...s, dbAt1m: s.dbAt1m + delta } : s,
            ),
          }
        : { noiseOffset: (nominal.noiseOffset ?? 0) + delta },
    );
  const offset = (dx: number, dy: number): Vec => [
    Math.min(g.size[0] - 0.01, Math.max(0.01, input.teacher[0] + dx)),
    Math.min(g.size[1] - 0.01, Math.max(0.01, input.teacher[1] + dy)),
    input.teacher[2],
  ];
  const factors = [
    {
      label: "Absorption ±20%",
      values: [0.8, 1.2].map((k) => evaluate({ alphaScale: (nominal.alphaScale ?? 1) * k })),
    },
    {
      label: "Attendance 80–100%",
      values: [evaluate({ students: Math.floor(nominal.students * 0.8) }), base],
    },
    { label: local ? "Window ±3 dB" : "Noise ±3 dB", values: [windowNoise(-3), windowNoise(3)] },
    {
      label: "Teacher ±0.3 m",
      values: [offset(0.3, 0), offset(-0.3, 0), offset(0, 0.3), offset(0, -0.3)].map((t) =>
        evaluate({}, t),
      ),
    },
  ];
  return plans.map((_, i) => {
    type Row = (typeof rows)[number][number];
    function range(read: (r: Row) => number) {
      const values = rows.map((r) => read(r[i]));
      return [Math.min(...values), Math.max(...values)] as const;
    }
    const tornado = factors
      .map((f) => {
        const values = f.values.map((v) => v[i] - base[i]);
        return { label: f.label, range: [Math.min(0, ...values), Math.max(0, ...values)] as const };
      })
      .sort((a, b) => b.range[1] - b.range[0] - a.range[1] + a.range[0]);
    return {
      truncated: rows.some((r) => r[i].truncated),
      tornado,
      sti: range((r) => r.sti),
      drr: range((r) => r.drr),
      c50: range((r) => r.c50),
      u50: range((r) => r.u50),
      bands: speechBands.map((hz, b) => ({
        hz,
        ap: range((r) => r.tails[b].ap),
        eyring: range((r) => r.tails[b].eyring),
        sabine: range((r) => r.tails[b].sabine),
        fitzroy: range((r) => r.tails[b].fitzroy),
        c50: range((r) => r.perBand[b].c50),
        u50: range((r) => r.perBand[b].u50),
        drr: range((r) => r.perBand[b].drr),
        sti: range((r) => r.perBand[b].sti),
      })),
    };
  });
}
