import { it, expect } from "vitest";
import { editable, build, presets } from "../src/components/classroom";
import {
  validOutline,
  conflicts,
  furnitureScale,
  isBox,
  area,
  type Point,
} from "../src/components/layoutModel";
import { scenarios } from "../src/engine/optimizer";
import { earBonus } from "../src/engine/acoustics";
import { defaultAssignment } from "../src/engine/seating";

const c = presets[0],
  scale = furnitureScale(c.size, c.rows, c.cols);
it("opens every preset without footprint collisions", () => {
  for (const p of presets) {
    const layout = editable(p);
    expect(isBox(layout, p.size)).toBe(true);
    const issues = conflicts(layout, furnitureScale(p.size, p.rows, p.cols));
    expect(issues.overlap.size + issues.outside.size).toBe(0);
  }
});
it("detects desks in the cutout and rejects crossed or doubled walls", () => {
  const layout = editable(c);
  const L: Point[] = [
    [0, 0],
    [9, 0],
    [9, 3.9],
    [5.94, 3.9],
    [5.94, 6.5],
    [0, 6.5],
  ];
  layout.outline = L;
  expect(validOutline(L)).toBe(true);
  expect(isBox(layout, c.size)).toBe(false);
  expect(area(L)).toBeCloseTo(50.544);
  expect(conflicts(layout, scale).outside.size).toBe(4);
  expect(
    validOutline([
      [0, 0],
      [8, 0],
      [2, 6],
      [2, 1],
      [7, 5],
      [0, 5],
    ]),
  ).toBe(false);
  expect(
    validOutline([
      [0, 0],
      [5, 0],
      [3, 0],
      [5, 5],
      [0, 5],
    ]),
  ).toBe(false);
});
it("checks rotated furniture and supports standalone chairs", () => {
  const l = editable(c);
  l.seats[0].at = [1.45, 3.25];
  l.seats[0].angle = 45;
  expect(conflicts(l, scale).overlap.has(0)).toBe(true);
  l.seats[0].at = [0.48, 0.48];
  expect(conflicts(l, scale).outside.has(1)).toBe(true);
  l.seats[0].kind = "chair";
  expect(conflicts(l, scale).outside.has(1)).toBe(false);
});
it("moves the simulated teacher, turns seats and preserves wheelchair requirements", () => {
  const layout = editable(c);
  layout.teacher.at = [1, 2];
  layout.teacher.angle = 90;
  layout.teacher.kind = "table";
  layout.seats[0].angle = 180;
  const request = build({ ...c, layout });
  expect(request.teacher).toEqual([1, 2, 1.58]);
  expect(scenarios(request, false).every((s) => s.facing[1] > 0.8)).toBe(true);
  const seat = request.seats[0];
  expect(earBonus(seat.position, request.teacher, "left", true, seat.angle)).toBeCloseTo(
    -earBonus(seat.position, request.teacher, "left"),
  );
  const assignment = defaultAssignment(request.students, request.seats);
  expect(request.seats[assignment[2]].aisle).toBe(true);
});
