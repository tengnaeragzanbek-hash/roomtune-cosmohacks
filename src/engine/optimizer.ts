import type { Prices } from "../data/materials";
import { prepare, type Scenario } from "./acoustics";
import { geometry, type Room, type Vec } from "./geometry";
import { unfold } from "./paths";
import { assign, hungarian, preferences, type Seat, type Student } from "./seating";
import { catalog, random, type Layout, type Sensitivity } from "./treatments";

export interface Request {
  room: Room;
  teacher: Vec;
  teacherAngle?: number;
  seats: Seat[];
  students: Student[];
  scenario: Omit<Scenario, "students">;
  mode: "lecture" | "group";
  budget: number;
  prices?: Partial<Prices>;
  seed?: number;
  target?: 0.4 | 0.6;
  earHeuristic?: boolean;
  peerWeight?: number;
  facingBoard?: boolean;
}
export type Progress = {
  stage: "paths" | "sensitivity" | "search" | "seating" | "benchmark" | "done";
  percent: number;
  sensitivity?: Sensitivity[];
};

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
export function worstFifth(values: number[]) {
  return mean(
    values
      .slice()
      .sort((a, b) => a - b)
      .slice(0, Math.ceil(values.length * 0.2)),
  );
}
function stats(xs: number[]) {
  return { mean: mean(xs), range: [Math.min(...xs), Math.max(...xs)] as const };
}

// Separate deterministic streams. Only the training stream enters search.
export function scenarios(input: Request, heldOut: boolean) {
  const rand = random((input.seed ?? 2026) ^ (heldOut ? 0x62acdaf1 : 0x173fc926));
  const jitter = (radius: number) => radius * (2 * rand() - 1);
  return Array.from({ length: heldOut ? 26 : 6 }, () => {
    const teacher = input.teacher.map((x, i) =>
      Math.max(0.001, Math.min(input.room.size[i] - 0.001, x + jitter(0.3))),
    ) as unknown as Vec;
    const angle =
      (input.facingBoard ? Math.PI : ((input.teacherAngle ?? 0) * Math.PI) / 180) +
      jitter(Math.PI / 6);
    const facing: Vec = [Math.cos(angle), Math.sin(angle), 0];
    const scenario: Scenario = {
      ...input.scenario,
      students: Math.round(input.students.length * (0.8 + 0.2 * rand())),
      alphaScale: (input.scenario.alphaScale ?? 1) * (1 + jitter(0.2)),
      noiseOffset: (input.scenario.noiseOffset ?? 0) + jitter(3),
    };
    return { scenario, teacher, facing };
  });
}

export function optimize(input: Request, progress: (p: Progress) => void = () => {}) {
  const { room, seats, students, budget, prices, seed = 2026, target = 0.6 } = input;
  if (!seats.length || students.length > seats.length) throw new RangeError("Invalid seat count");
  const g = geometry(room),
    materials = catalog(g, budget, prices);
  const mix = input.mode === "group" ? (input.peerWeight ?? 0.5) : 0;
  if (!(mix >= 0 && mix <= 1)) throw new RangeError("Invalid peer weight");
  const indices = seats.map((_, i) => i);
  const inside = (p: Vec) => p.every((x, i) => x > 0 && x < g.size[i]);
  if (!inside(input.teacher) || seats.some((s) => !inside(s.position)))
    throw new RangeError("Point outside room");
  const distances = seats.map((s, i) =>
    seats.map((t, j) => {
      const d = Math.hypot(...s.position.map((v, k) => v - t.position[k]));
      if (i !== j && d === 0) throw new RangeError("Duplicate seat");
      return d;
    }),
  );
  const bonuses = preferences(students, seats, input.teacher, g.size[0], input.earHeuristic);
  // Keep roster order as closely as possible while respecting the aisle mask.
  const original = hungarian(
    bonuses.map((row, i) => row.map((b, j) => (Number.isFinite(b) ? -Math.abs(i - j) : -Infinity))),
  );
  const groups = students.map((s, i) =>
    s.group === undefined ? "auto:" + Math.floor(i / 4) : "named:" + s.group,
  );
  const peers = groups.map((group, i) =>
    groups.flatMap((other, j) => (group === other && i !== j ? [j] : [])),
  );
  let truncated = false;
  function compile(sample: ReturnType<typeof scenarios>[number]) {
    const model = prepare(g, sample.scenario);
    const receivers = seats.map(({ position }) =>
      model.compile(unfold(g, sample.teacher, position, sample.facing), position),
    );
    truncated ||= receivers.some((r) => r.truncated);
    return { model, receivers };
  }
  progress({ stage: "paths", percent: 0 });
  const train = scenarios(input, false).map(compile);
  function evaluate(sample: ReturnType<typeof compile>, plan: Layout, assignment: number[]) {
    const field = sample.model.field(plan);
    const mid = (field.tails[0].ap + field.tails[1].ap) / 2;
    const lecture = sample.receivers.map((r) => r.u50(field));
    const values = assignment.length
      ? assignment.map((a, i) => {
          let useful = lecture[a];
          if (mix && peers[i].length) {
            let sum = 0;
            for (const j of peers[i])
              sum += sample.receivers[a].u50(field, distances[a][assignment[j]]);
            useful += mix * (sum / peers[i].length - useful);
          }
          return useful;
        })
      : lecture;
    // Preference bonuses are utility only. Never report them as acoustic dB.
    const utility = assignment.length
      ? values.map((v, i) => v + bonuses[i][assignment[i]])
      : values;
    const score =
      0.65 * worstFifth(utility) +
      0.35 * mean(utility) -
      3 * Math.max(0, mid - target) -
      0.01 * Object.keys(plan).length;
    if (!Number.isFinite(score)) throw new RangeError("Invalid acoustic inputs");
    return { score, mid, worst: worstFifth(values), average: mean(values), lecture, values };
  }
  function objective(assignment: number[]) {
    const cache = new Map<string, number>();
    return (plan: Layout) => {
      const key = JSON.stringify(plan);
      let result = cache.get(key);
      if (result === undefined) {
        result = mean(train.map((sample) => evaluate(sample, plan, assignment).score));
        cache.set(key, result);
      }
      return result;
    };
  }
  function seating(plan: Layout) {
    const lecture = indices.map(() => 0),
      pair = indices.map(() => indices.map(() => 0));
    for (const { model, receivers } of train) {
      const field = model.field(plan);
      for (const i of indices) {
        lecture[i] += receivers[i].u50(field) / train.length;
        if (mix)
          for (const j of indices)
            if (i !== j) pair[i][j] += receivers[i].u50(field, distances[i][j]) / train.length;
      }
    }
    return assign(lecture, bonuses, peers, pair, mix);
  }
  const initial = objective(original);
  const sensitivity = materials.sensitivity(initial);
  progress({ stage: "sensitivity", percent: 10, sensitivity });
  const start = materials.greedy(initial);
  const candidate = materials.anneal(start, initial, random(seed), (f) =>
    progress({ stage: "search", percent: 20 + Math.floor(40 * f) }),
  );
  progress({ stage: "seating", percent: 60 });
  const first = seating(candidate);
  const plan = materials.polish(candidate, objective(first));
  const assignment = seating(plan);

  // Freeze every decision before constructing even one test receiver.
  const entries = [
    { name: "original", plan: {}, assignment: original },
    ...(["uniform", "back", "ceiling"] as const).map((name) => ({
      name,
      plan: materials.baseline(name),
      assignment: original,
    })),
    { name: "roomtune", plan, assignment },
    ...Array.from({ length: 50 }, (_, i) => ({
      name: "random",
      plan: materials.baseline("random", seed + 1009 * (i + 1)),
      assignment: original,
    })),
  ];
  const rows = entries.map(() => [] as ReturnType<typeof evaluate>[]);
  const test = scenarios(input, true);
  test.forEach((scenario, i) => {
    progress({ stage: "benchmark", percent: 65 + Math.floor((34 * i) / test.length) });
    const sample = compile(scenario);
    entries.forEach((entry, k) => rows[k].push(evaluate(sample, entry.plan, entry.assignment)));
  });
  type Row = ReturnType<typeof evaluate>;
  function summarize(results: Row[]) {
    return {
      score: stats(results.map((r) => r.score)),
      midRT: stats(results.map((r) => r.mid)),
      worstU50: stats(results.map((r) => r.worst)),
      meanU50: stats(results.map((r) => r.average)),
      delta: stats(results.map((r, i) => r.score - rows[0][i % test.length].score)),
    };
  }
  const benchmarks = entries.slice(0, 5).map((entry, i) => ({
    ...entry,
    cost: materials.cost(entry.plan),
    ...summarize(rows[i]),
    seatU50: indices.map((j) => stats(rows[i].map((r) => r.lecture[j]))),
    studentU50: entry.assignment.map((_, j) => stats(rows[i].map((r) => r.values[j]))),
  }));
  const randomRows = rows.slice(5);
  const scores = randomRows.map((rs) => mean(rs.map((r) => r.score)));
  const center = mean(scores);
  // Two-sided Student t, 49 degrees of freedom, across seed means.
  const margin = 2.009575 * Math.sqrt(mean(scores.map((s) => (s - center) ** 2)) / 49);
  const randomBaseline = {
    name: "random",
    seeds: scores.length,
    ...summarize(randomRows.flat()),
    cost: stats(entries.slice(5).map((e) => materials.cost(e.plan))),
    scoreCI95: [center - margin, center + margin] as const,
  };
  progress({ stage: "done", percent: 100 });
  return {
    plan,
    cost: materials.cost(plan),
    assignment,
    sensitivity,
    benchmarks,
    randomBaseline,
    trainingCount: train.length,
    testCount: test.length,
    truncated,
  };
}
