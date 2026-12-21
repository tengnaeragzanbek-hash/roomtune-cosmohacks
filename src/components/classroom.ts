import corner from "../../public/presets/corner.json";
import ceiling from "../../public/presets/ceiling.json";
import seminar from "../../public/presets/seminar.json";
import type { Noise, Scenario } from "../engine/acoustics";
import type { Opening, Vec, Geometry, Zone } from "../engine/geometry";
import type { Student } from "../engine/seating";
import type { Request, optimize, Progress } from "../engine/optimizer";
import type { Surface, Prices } from "../data/materials";
import { rectangle, isBox, type Layout } from "./layoutModel";

export type Config = {
  layout?: Layout;
  name: string;
  size: Vec;
  rows: number;
  cols: number;
  count: number;
  clothing: Scenario["clothing"];
  background: Scenario["background"];
  budget: number;
  mode: Request["mode"];
  wall: Surface;
  floor: Surface;
  ceiling: Surface;
  window: "none" | "single" | "double";
  windowSpan: number;
  door: "none" | "right" | "back";
  board: "none" | "black" | "white";
  hvac: "none" | "left" | "right";
  street: boolean;
  hall: boolean;
  profiles: Student[];
  target: 0.4 | 0.6;
  earHeuristic: boolean;
  prices: Partial<Prices>;
  facingBoard: boolean;
};
export const presets = [corner, ceiling, seminar] as unknown as Config[];
export function build(c: Config): Request {
  const [x, y, z] = c.size,
    openings: Opening[] = [],
    sources: Noise[] = [];
  const span = (x * c.windowSpan) / 100;
  if (c.window !== "none") {
    openings.push({
      kind: "window",
      face: "left",
      surface: c.window,
      rect: [(x - span) / 2, 0.85, (x + span) / 2, z - 0.38],
    });
    if (c.street) sources.push({ kind: "window", position: [x * 0.57, 0, 1.6], dbAt1m: 55 });
  }
  if (c.door !== "none") {
    const end = (c.door === "back" ? y : x) - 0.25;
    openings.push({ kind: "door", face: c.door, rect: [end - 1, 0, end, 2.12] });
    if (c.hall)
      sources.push({
        kind: "door",
        position: c.door === "back" ? [x, end - 0.5, 1.4] : [end - 0.5, y, 1.4],
        dbAt1m: 52,
      });
  }
  if (c.board !== "none")
    openings.push({ kind: "board", face: "front", rect: [y * 0.2, 0.87, y * 0.8, z * 0.72] });
  if (c.hvac !== "none")
    sources.push({
      kind: "hvac",
      position: [0.12, c.hvac === "left" ? 0.6 : y - 0.6, z - 0.45],
      dbAt1m: 46,
    });
  const seats = Array.from({ length: c.rows * c.cols }, (_, i) => {
    const col = i % c.cols,
      row = Math.floor(i / c.cols);
    const position: Vec = [
      1.65 + ((row + 0.52) * (x - 1.75)) / c.rows,
      ((col + 0.5) * y) / c.cols,
      1.2,
    ];
    return { position, aisle: col === 0 || col === c.cols - 1 };
  });
  const { wall: front, ceiling, floor } = c;
  const rectangular = isBox(c.layout, c.size);
  return {
    room: {
      size: c.size,
      openings: rectangular ? openings : [],
      surfaces: { front, back: front, left: front, right: front, ceiling, floor },
    },
    teacher: c.layout ? [...c.layout.teacher.at, 1.58] : [0.95, y * 0.5, 1.58],
    teacherAngle: c.layout?.teacher.angle,
    seats: c.layout
      ? c.layout.seats.map((s) => ({
          position: [...s.at, 1.2] as Vec,
          aisle: s.aisle,
          angle: s.angle,
        }))
      : seats,
    students: Array.from({ length: c.count }, (_, i) => c.profiles[i] ?? {}),
    scenario: {
      background: c.background,
      clothing: c.clothing,
      sources: rectangular ? sources : [],
    },
    mode: c.mode,
    budget: c.budget,
    prices: c.prices,
    target: c.target,
    earHeuristic: c.earHeuristic,
    facingBoard: c.facingBoard,
  };
}
export function editable(c: Config): Layout {
  if (c.layout) return c.layout;
  const input = build(c);
  return {
    outline: rectangle(c.size),
    teacher: { at: [input.teacher[0], input.teacher[1]], angle: 0, kind: "lectern", aisle: false },
    seats: input.seats.map((s) => ({
      at: [s.position[0], s.position[1]],
      angle: 0,
      kind: "desk",
      aisle: s.aisle,
    })),
  };
}
export type Result = ReturnType<typeof optimize>;
export type SceneProps = {
  input: Request;
  g: Geometry;
  config: Config;
  selected: number | null;
  select: (i: number) => void;
  layer: string;
  result?: Result;
  sensitivity?: Progress["sensitivity"];
  after: boolean;
  zoom: number;
  reset: number;
  scores: number[];
  assignment: number[];
  fallback: () => void;
};
export function badge(p: SceneProps, index: number) {
  const student = p.input.students[p.assignment.indexOf(index)];
  return student?.wheelchair
    ? "♿"
    : student?.betterEar === "left"
      ? "L"
      : student?.betterEar === "right"
        ? "R"
        : student?.preferFront
          ? "F"
          : "";
}
export const palette = ["#443983", "#31688e", "#21918c", "#5ec962", "#fde725"];
export function heat(value: number) {
  return palette[Math.max(0, Math.min(4, Math.round((value + 10) / 3)))];
}
export function overlay(p: SceneProps, z: Zone) {
  if (p.layer === "Sensitivity") {
    const data = p.sensitivity ?? [],
      s = data.find((v) => v.zone === z.id);
    if (!s || s.material === "none") return;
    const max = Math.max(0.00001, ...data.map((v) => v.gainPerDollar ?? 0));
    return palette[Math.round(4 * Math.max(0, (s.gainPerDollar ?? 0) / max))];
  }
  if (p.layer === "Materials" && p.after && p.result?.plan[z.id]) return "#059b87";
}
export const label = (i: number, cols: number) =>
  String.fromCharCode(65 + Math.floor(i / cols)) + (1 + (i % cols));
export const interval = (a: readonly number[], digits = 1) =>
  a.map((v) => v.toFixed(digits).replace("-", "−")).join(" – ");
