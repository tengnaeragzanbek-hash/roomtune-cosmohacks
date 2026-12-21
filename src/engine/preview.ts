import { prepare } from "./acoustics";
import { geometry } from "./geometry";
import { scenarios, worstFifth, type Request } from "./optimizer";
import { unfold } from "./paths";
import { defaultAssignment } from "./seating";

export function preview(input: Request) {
  const g = geometry(input.room);
  const assignment = defaultAssignment(input.students, input.seats);
  const rows = scenarios(input, false).map(({ scenario, teacher, facing }) => {
    const model = prepare(g, scenario),
      field = model.field();
    const scores = input.seats.map(({ position }) =>
      model.compile(unfold(g, teacher, position, facing), position).u50(field),
    );
    const used = assignment.length ? assignment.map((i) => scores[i]) : scores;
    const mid = (key: "ap" | "eyring" | "schroeder") =>
      (field.tails[0][key] + field.tails[1][key]) / 2;
    return {
      scores,
      mid: mid("ap"),
      eyring: mid("eyring"),
      limit: mid("schroeder") * 3,
      worst: worstFifth(used),
      average: used.reduce((a, b) => a + b) / used.length,
    };
  });
  function stats(read: (r: (typeof rows)[number]) => number) {
    const values = rows.map(read);
    return {
      mean: values.reduce((a, b) => a + b) / values.length,
      range: [Math.min(...values), Math.max(...values)] as const,
    };
  }
  return {
    assignment,
    seatU50: input.seats.map((_, i) => stats((r) => r.scores[i])),
    midRT: stats((r) => r.mid),
    eyring: stats((r) => r.eyring),
    limit: stats((r) => r.limit),
    worstU50: stats((r) => r.worst),
    meanU50: stats((r) => r.average),
  };
}
