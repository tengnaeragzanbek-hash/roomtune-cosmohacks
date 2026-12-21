import { earBonus } from "./acoustics";
import type { Vec } from "./geometry";

export interface Seat {
  angle?: number;
  position: Vec;
  aisle: boolean;
}
export interface Student {
  wheelchair?: boolean;
  betterEar?: "left" | "right" | "both";
  preferFront?: boolean;
  group?: string;
}

// Rectangular Hungarian minimization of negative utility. A forbidden edge
// has utility -Infinity. Column zero starts each augmenting path.
export function hungarian(utility: number[][]) {
  const n = utility.length,
    m = utility[0]?.length ?? 0;
  if (n > m || utility.some((row) => row.length !== m)) throw new RangeError("Invalid seat count");
  const u = new Float64Array(n + 1),
    v = new Float64Array(m + 1);
  const owner = new Int32Array(m + 1),
    previous = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    owner[0] = i;
    let j = 0;
    const slack = new Float64Array(m + 1).fill(Infinity),
      seen = new Uint8Array(m + 1);
    do {
      seen[j] = 1;
      const row = owner[j];
      let delta = Infinity,
        next = 0;
      for (let k = 1; k <= m; k++)
        if (!seen[k]) {
          const reduced = -utility[row - 1][k - 1] - u[row] - v[k];
          if (reduced < slack[k]) {
            slack[k] = reduced;
            previous[k] = j;
          }
          if (slack[k] < delta) {
            delta = slack[k];
            next = k;
          }
        }
      if (!Number.isFinite(delta)) throw new RangeError("Insufficient accessible aisle seats");
      for (let k = 0; k <= m; k++) {
        if (seen[k]) {
          u[owner[k]] += delta;
          v[k] -= delta;
        } else slack[k] -= delta;
      }
      j = next;
    } while (owner[j]);
    do {
      const last = previous[j];
      owner[j] = owner[last];
      j = last;
    } while (j);
  }
  const result = Array<number>(n);
  for (let j = 1; j <= m; j++) if (owner[j]) result[owner[j] - 1] = j - 1;
  return result;
}

export function defaultAssignment(students: Student[], seats: Seat[]) {
  return hungarian(
    students.map((s, i) =>
      seats.map((seat, j) => (s.wheelchair && !seat.aisle ? -Infinity : -Math.abs(i - j))),
    ),
  );
}

export function preferences(
  students: Student[],
  seats: Seat[],
  teacher: Vec,
  length: number,
  ears = true,
) {
  return students.map((s) =>
    seats.map(({ aisle, position, angle }) => {
      if (s.wheelchair && !aisle) return -Infinity;
      return (
        earBonus(position, teacher, s.betterEar ?? "both", ears, angle) +
        (s.preferFront ? 3 * (1 - position[0] / length) : 0)
      );
    }),
  );
}

// Group utility depends on who occupies the other seats. Include moves to
// vacant seats by padding the permutation with unassigned seat indices.
export function assign(
  lecture: number[],
  bonuses: number[][],
  peers: number[][],
  pair: number[][],
  mix: number,
) {
  const utility = bonuses.map((row) => row.map((bonus, j) => bonus + lecture[j]));
  const initial = hungarian(utility);
  if (!mix || !initial.length) return initial;
  const order = initial.concat(lecture.map((_, j) => j).filter((j) => !initial.includes(j)));
  function score() {
    let total = 0;
    for (let i = 0; i < initial.length; i++) {
      const a = order[i],
        group = peers[i];
      if (!Number.isFinite(bonuses[i][a])) return -Infinity;
      let sum = 0;
      for (const j of group) sum += pair[a][order[j]];
      total +=
        bonuses[i][a] +
        (group.length ? (1 - mix) * lecture[a] + (mix * sum) / group.length : lecture[a]);
    }
    return total;
  }
  function swap(i: number, j: number) {
    [order[i], order[j]] = [order[j], order[i]];
  }
  let best = score();
  for (let pass = 0; pass < order.length; pass++) {
    let changed = false;
    for (let i = 0; i < initial.length; i++)
      for (let j = i + 1; j < order.length; j++) {
        swap(i, j);
        const candidate = score();
        if (candidate > best + 1e-9) {
          best = candidate;
          changed = true;
        } else swap(i, j);
      }
    if (!changed) break;
  }
  return order.slice(0, initial.length);
}
