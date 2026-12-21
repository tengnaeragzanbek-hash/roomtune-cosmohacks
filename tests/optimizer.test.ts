import { it, expect } from "vitest";
import { optimize, scenarios, worstFifth, type Request } from "../src/engine/optimizer";
import { geometry } from "../src/engine/geometry";
import { prepare } from "../src/engine/acoustics";
import { unfold } from "../src/engine/paths";
import { assign, hungarian, preferences } from "../src/engine/seating";
import { defaultPrices } from "../src/data/materials";
import { catalog } from "../src/engine/treatments";

const small: Request = {
  room: { size: [9, 6.5, 3.2], openings: [{ kind: "window", face: "left", rect: [1, 1, 5, 2.6] }] },
  teacher: [1, 3, 1.55],
  budget: 77.25,
  prices: { pet_felt_12mm: 7.3 },
  scenario: {
    background: "normal",
    clothing: "winter",
    sources: [{ kind: "window", position: [2, 0, 1.4], dbAt1m: 55 }],
  },
  students: [
    { wheelchair: true },
    { betterEar: "left" },
    { betterEar: "right" },
    { preferFront: true },
  ],
  seats: Array.from({ length: 6 }, (_, i) => ({
    position: [2 + Math.floor(i / 2) * 2, i % 2 ? 5 : 1, 1.2],
    aisle: i === 5,
  })),
  mode: "lecture",
};

it("maximizes rectangular utility with hard exclusions", () => {
  expect(
    hungarian([
      [9, 8, 0],
      [10, 0, 1],
    ]),
  ).toEqual([1, 0]);
  expect(
    hungarian([
      [9, 8, 0],
      [10, -Infinity, -Infinity],
    ]),
  ).toEqual([1, 0]);
  expect(() =>
    hungarian([
      [0, -Infinity],
      [0, -Infinity],
    ]),
  ).toThrow(/aisle/);
  expect(worstFifth([10, 8, -2, 1, 3, 0])).toBe(-1);
});
it("assigns opposite ears and can switch to nearby discussion partners", () => {
  const bonus = preferences(
    [{ betterEar: "left" }, { betterEar: "right" }],
    small.seats.slice(0, 2),
    small.teacher,
    9,
  );
  expect(assign([0, 0], bonus, [[], []], [], 0)).toEqual([1, 0]);
  const group = assign(
    [4, 3, 1],
    [
      [0, 0, 0],
      [0, 0, 0],
    ],
    [[1], [0]],
    [
      [0, 0, 10],
      [0, 0, 0],
      [10, 0, 0],
    ],
    0.8,
  );
  expect(group.sort()).toEqual([0, 2]);
});
it("rejects impossible rosters, negative prices and invalid budgets", () => {
  expect(() => optimize({ ...small, students: Array(7).fill({}) })).toThrow(/count/);
  expect(() =>
    optimize({ ...small, students: [{ wheelchair: true }, { wheelchair: true }] }),
  ).toThrow(/aisle/);
  expect(() => optimize({ ...small, prices: { thick_curtain: -1 } })).toThrow(/price/);
  expect(() => optimize({ ...small, budget: NaN })).toThrow(/budget/);
});
it("keeps training and reporting separate and deterministic", () => {
  const train = scenarios(small, false),
    test = scenarios(small, true);
  expect(train).toHaveLength(6);
  expect(test).toHaveLength(26);
  expect(train).toEqual(scenarios(small, false));
  expect(new Set([...train, ...test].map((s) => JSON.stringify(s))).size).toBe(32);
});
it("fast U50 matches the full four-band receiver", () => {
  const g = geometry(small.room),
    m = prepare(g, { ...small.scenario, students: 4 });
  const p = small.seats[0].position;
  const r = m.compile(unfold(g, small.teacher, p), p);
  const f = m.field({ [g.at("left", 3, 2)]: "thick_curtain" });
  expect(r.u50(f)).toBeCloseTo(r.evaluate(f).u50, 10);
});
it("respects budget, material and aisle masks for every comparison and emits sensitivity early", () => {
  const events: number[] = [];
  const result = optimize(small, (p) => {
    events.push(p.percent);
    if (p.stage === "sensitivity") expect(p.sensitivity?.length).toBeGreaterThanOrEqual(24);
  });
  expect(events).toEqual(events.slice().sort((a, b) => a - b));
  expect(events.at(-1)).toBe(100);
  expect(result).toEqual(optimize(small));
  expect(result.benchmarks.map((b) => b.name)).toEqual([
    "original",
    "uniform",
    "back",
    "ceiling",
    "roomtune",
  ]);
  const g = geometry(small.room),
    prices = { ...defaultPrices, ...small.prices };
  for (const b of result.benchmarks) {
    let total = 0;
    for (const [id, t] of Object.entries(b.plan)) {
      expect(g.zones[+id].allowed).toContain(t);
      total += g.zones[+id].area * prices[t];
    }
    expect(b.cost).toBeCloseTo(total, 8);
    expect(total).toBeLessThanOrEqual(small.budget);
    expect(b.assignment[0]).toBe(5);
    expect(new Set(b.assignment).size).toBe(4);
    expect(b.midRT.range[0]).toBeLessThan(b.midRT.range[1]);
    expect(b.delta.mean).toBeCloseTo(b.score.mean - result.benchmarks[0].score.mean);
  }
  expect(result.cost).toBeGreaterThan(0);
  const random = result.randomBaseline;
  expect(random.seeds).toBe(50);
  expect(random.cost.range[1]).toBeLessThanOrEqual(small.budget);
  expect(random.scoreCI95[0]).toBeLessThanOrEqual(random.score.mean);
  expect(random.scoreCI95[1]).toBeGreaterThanOrEqual(random.score.mean);
}, 20000);
it("supports an empty room with no budget", () => {
  const r = optimize({ ...small, students: [], budget: 0 });
  expect(r.assignment).toEqual([]);
  expect(r.plan).toEqual({});
  expect(r.randomBaseline.cost.mean).toBe(0);
  expect(r.benchmarks.every((b) => b.delta.mean === 0)).toBe(true);
});
it("handles free materials without dividing by zero", () => {
  const c = catalog(geometry(small.room), 0, { pet_felt_12mm: 0 });
  const map = c.sensitivity((p) => Object.keys(p).length);
  expect(map.some((s) => s.material === "pet_felt_12mm")).toBe(true);
  expect(map.every((s) => s.gainPerDollar === null)).toBe(true);
});
it("runs a 25-seat discussion with accessible seating", () => {
  const start = performance.now();
  const r = optimize({
    ...small,
    budget: 200,
    mode: "group",
    students: Array.from({ length: 25 }, (_, i) => small.students[i] ?? {}),
    seats: Array.from({ length: 25 }, (_, i) => ({
      position: [2.5 + Math.floor(i / 5) * 1.35, 1 + (i % 5) * 1.1, 1.2],
      aisle: i % 5 === 4,
    })),
  });
  console.log("25-seat group run (ms)", Math.round(performance.now() - start));
  expect(r.assignment[0] % 5).toBe(4);
  expect(new Set(r.assignment).size).toBe(25);
  expect(r.cost).toBeLessThanOrEqual(200);
  expect(r.benchmarks[4].studentU50).toHaveLength(25);
}, 30000);
