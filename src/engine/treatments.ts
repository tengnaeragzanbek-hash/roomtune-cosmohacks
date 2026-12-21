import { defaultPrices, type Prices, type Treatment } from "../data/materials";
import type { Geometry, Zone } from "./geometry";

export type Layout = Record<number, Treatment>;
export type Sensitivity = {
  zone: number;
  material: Treatment;
  gain: number;
  cost: number;
  gainPerDollar: number | null;
};
export function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function catalog(g: Geometry, budget: number, overrides: Partial<Prices> = {}) {
  const prices = { ...defaultPrices, ...overrides, none: 0 };
  if (![budget, ...Object.values(prices)].every((v) => Number.isFinite(v) && v >= 0))
    throw new RangeError("Invalid price or budget");
  const zones = g.zones.filter((z) => z.allowed.length > 1);
  function cost(plan: Layout) {
    let total = 0;
    for (const key in plan) total += g.zones[+key].area * prices[plan[+key]];
    return total;
  }
  const options = (z: Zone) =>
    z.allowed.filter((t) => t !== "none" && prices[t] * z.area <= budget);
  function change(plan: Layout, id: number, t: Treatment) {
    const next = { ...plan };
    if (t === "none") delete next[id];
    else next[id] = t;
    return next;
  }
  function feasible(plan: Layout) {
    return (
      cost(plan) <= budget && Object.keys(plan).every((k) => g.zones[+k].allowed.includes(plan[+k]))
    );
  }
  function sensitivity(score: (p: Layout) => number): Sensitivity[] {
    const base = score({});
    return zones.map((z) => {
      let material: Treatment = "none",
        gain = -Infinity;
      for (const t of options(z)) {
        const delta = score({ [z.id]: t }) - base;
        if (delta > gain) {
          gain = delta;
          material = t;
        }
      }
      const dollars = prices[material] * z.area;
      return {
        zone: z.id,
        material,
        gain: material === "none" ? 0 : gain,
        cost: dollars,
        gainPerDollar: dollars ? gain / dollars : null,
      };
    });
  }

  // Recompute marginal gains after each addition.
  function greedy(score: (p: Layout) => number) {
    let plan: Layout = {};
    while (true) {
      const start = score(plan);
      let best = 0,
        next = plan;
      for (const z of zones)
        if (!plan[z.id])
          for (const t of options(z)) {
            const trial = change(plan, z.id, t);
            if (cost(trial) > budget) continue;
            const gain = (score(trial) - start) / Math.max(0.01, z.area * prices[t]);
            if (gain > best) {
              best = gain;
              next = trial;
            }
          }
      if (plan === next) return plan;
      plan = next;
    }
  }
  function anneal(
    start: Layout,
    score: (p: Layout) => number,
    rng: () => number,
    tick: (fraction: number) => void,
  ) {
    let best = start,
      top = score(start);
    const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
    for (let run = 0; run < 3; run++) {
      let current = run === 0 ? start : run === 1 ? {} : best,
        value = score(current);
      for (let i = 0; i < 1500; i++) {
        if (i % 150 === 0) tick((run + i / 1500) / 3);
        const occupied = Object.keys(current);
        const a = occupied.length && rng() < 0.65 ? g.zones[+pick(occupied)] : pick(zones);
        let trial: Layout;
        if (rng() < 0.35) {
          const b = pick(zones);
          if (current[a.id] === current[b.id]) continue;
          trial = change(
            change(current, a.id, current[b.id] ?? "none"),
            b.id,
            current[a.id] ?? "none",
          );
        } else {
          const t = pick(a.allowed);
          if (t === (current[a.id] ?? "none")) continue;
          trial = change(current, a.id, t);
        }
        if (!feasible(trial)) continue;
        const candidate = score(trial);
        const temperature = 0.35 * Math.pow(0.005, i / 1500);
        if (candidate >= value || rng() < Math.exp((candidate - value) / temperature)) {
          current = trial;
          value = candidate;
          if (value > top) {
            top = value;
            best = current;
          }
        }
      }
    }
    return best;
  }
  // Best single edit or pair exchange per round, under the same hard cap.
  function polish(plan: Layout, score: (p: Layout) => number) {
    for (let pass = 0; pass < 2; pass++) {
      let best = plan,
        top = score(plan);
      function consider(p: Layout) {
        if (!feasible(p)) return;
        const v = score(p);
        if (v > top) {
          best = p;
          top = v;
        }
      }
      for (const a of zones) {
        for (const t of a.allowed)
          if (t !== (plan[a.id] ?? "none")) consider(change(plan, a.id, t));
        for (const b of zones)
          if (b.id > a.id && plan[a.id] !== plan[b.id])
            consider(change(change(plan, a.id, plan[b.id] ?? "none"), b.id, plan[a.id] ?? "none"));
      }
      if (best === plan) break;
      plan = best;
    }
    return plan;
  }

  function baseline(kind: "random" | "uniform" | "back" | "ceiling", seed = 0) {
    const rng = random(seed);
    const order = zones.slice();
    if (kind === "random") {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    } else if (kind === "uniform") {
      // Round-robin across faces. Within each face choose the zone farthest
      // from the nearest previous pick so the baseline does not cluster.
      const center = (z: Zone) => {
        const [a, b, c, d] = z.parts[0];
        return [(a + c) / 2, (b + d) / 2];
      };
      const queues = Array.from(new Set(zones.map((z) => z.face)), (face) => {
        const remaining = zones.filter((z) => z.face === face);
        const picks: Zone[] = [];
        while (remaining.length) {
          const distance = (z: Zone) => {
            const [u, v] = center(z);
            return Math.min(
              ...picks.map((other) => {
                const [x, y] = center(other);
                return Math.hypot(u - x, v - y);
              }),
            );
          };
          remaining.sort((a, b) => distance(b) - distance(a));
          picks.push(remaining.shift()!);
        }
        return picks;
      });
      order.length = 0;
      while (order.length < zones.length)
        for (const q of queues) if (q.length) order.push(q.shift()!);
    } else {
      const priority = (z: Zone) => {
        if (kind === "back") return z.face === "back" ? 0 : 1;
        if (z.face !== "ceiling") return Infinity;
        const [a, b, c, d] = z.parts[0];
        return Math.hypot(a + c - g.size[0], b + d - g.size[1]);
      };
      order.sort((a, b) => priority(a) - priority(b));
    }
    let plan: Layout = {};
    for (const z of order) {
      const choices = options(z).filter((t) => cost(change(plan, z.id, t)) <= budget);
      if (!choices.length) continue;
      choices.sort((a, b) => prices[a] - prices[b]);
      plan[z.id] = kind === "random" ? choices[Math.floor(rng() * choices.length)] : choices[0];
    }
    return plan;
  }
  return { cost, sensitivity, greedy, anneal, polish, baseline };
}
