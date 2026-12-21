import { expect, it } from "vitest";
import { build, presets, heat } from "../src/components/classroom";
import { geometry } from "../src/engine/geometry";
import { preview } from "../src/engine/preview";
import { prepare } from "../src/engine/acoustics";

it("previews all three static classrooms with one range per desk", () => {
  for (const c of presets) {
    const input = build(c);
    const p = preview(input);
    expect(p.seatU50.length).toBe(c.rows * c.cols);
    expect(p.midRT.range[0]).toBeLessThan(p.midRT.range[1]);
    expect(p.assignment.length).toBe(c.count);
    input.students.forEach((s, i) => {
      if (s.wheelchair) expect(input.seats[p.assignment[i]].aisle).toBe(true);
    });
  }
});
it("matches the ceiling reference at nominal absorption", () => {
  const input = build(presets[1]);
  const t = prepare(geometry(input.room), { ...input.scenario, students: 0 }).field().tails[0];
  expect(t.eyring).toBeCloseTo(0.58, 2);
  expect(t.ap).toBeCloseTo(0.86, 2);
});
it("keeps openings in bounds and drops noise when an opening is removed", () => {
  for (const c of presets) {
    const input = build({ ...c, size: [6, 5, 2.5], window: "none", door: "none", hvac: "none" });
    expect(input.scenario.sources).toHaveLength(0);
    expect(geometry(input.room).zones.length).toBeGreaterThan(23);
  }
  expect(heat(-100)).toBe(heat(-10));
  expect(heat(100)).toBe(heat(2));
});
