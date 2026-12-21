// Illustrative inputs only. Run against a local checkout of the browser engine.
import { readFileSync, writeFileSync } from "node:fs";
import { root } from "./engine_root.mjs";
const { optimize } = await import(new URL("engine/optimizer.ts", root));
const { geometry } = await import(new URL("engine/geometry.ts", root));
const { unfold } = await import(new URL("engine/paths.ts", root));
const { prepare } = await import(new URL("engine/acoustics.ts", root));

const rooms = process.argv[5] ? JSON.parse(readFileSync(process.argv[5], "utf8")).rooms : [
  { name: "Bare classroom", room: { size: [9, 6.5, 3.2] }, background: "normal" },
  { name: "Window classroom", room: {
    size: [8, 6, 3], surfaces: { floor: "hardwood", back: "brick" },
    openings: [{ face: "left", kind: "window", rect: [2, 1, 6, 2.5], surface: "single" }],
  }, background: "openWindow" },
];

// One change at a time, holding treatments, source direction and seat grid fixed.
function sensitivity(input, plan) {
  const g = geometry(input.room);
  const paths = input.seats.map(s => unfold(g, input.teacher, s.position, [1, 0, 0]));
  function meanU50(change) {
    const model = prepare(g, { ...input.scenario, students: input.students.length, ...change });
    const field = model.field(plan);
    const scores = paths.map((p, i) => {
      const receiver = model.compile(p, input.seats[i].position);
      if (receiver.truncated) throw Error("Incomplete reflection window");
      return receiver.u50(field);
    });
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  }
  const baseline = meanU50({});
  const factors = [
    ["Absorption scale", "alphaScale", 0.8, 1.2],
    ["Background offset (dB)", "noiseOffset", -3, 3],
    ["Teacher at 1 m (dB)", "teacherDb", 60, 66],
    ["Students", "students", 16, 20],
  ].map(([label, key, low, high]) => ({
    label, low, high, lowU50: meanU50({ [key]: low }), highU50: meanU50({ [key]: high }),
  }));
  return { baseline, factors };
}

const runs = [];
for (const { name, room, background } of rooms) {
  const [x, y] = room.size;
  const seats = Array.from({ length: 20 }, (_, i) => ({
    position: [2.4 + Math.floor(i / 4) * (x - 3.4) / 4, (i % 4 + 0.5) * y / 4, 1.2],
    aisle: i % 4 === 1 || i % 4 === 2,
  }));
  for (const budget of [150, 300, 600]) {
    const input = {
      room, teacher: [1.2, y / 2, 1.55], seats, students: seats.map(() => ({})),
      scenario: { clothing: "light", background }, mode: "lecture", budget, seed: 2026,
    };
    const result = optimize(input);
    if (result.truncated) throw Error("Truncated paths in " + name);
    const benchmarks = result.benchmarks.map(({ name, cost, score, meanU50, worstU50, midRT }) =>
      ({ name, cost, score, meanU50, worstU50, midRT }));
    runs.push({
      room: name, budget, benchmarks, randomBaseline: result.randomBaseline,
      testCount: result.testCount, truncated: result.truncated, plan: result.plan,
      ...(budget === 300 ? { sweep: sensitivity(input, result.plan) } : {}),
    });
    console.log(name, budget, benchmarks.map(b => b.score.mean.toFixed(2)));
  }
}
const data = { example: true, revision: process.argv[3] || "local working tree", rooms, runs };
writeFileSync(process.argv[4] || "benchmark.example.json", JSON.stringify(data, null, 2) + "\n");
