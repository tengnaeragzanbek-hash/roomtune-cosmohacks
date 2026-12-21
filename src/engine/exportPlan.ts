import { defaultPrices, treatments, type Treatment } from "../data/materials";
import { build, interval, label, type Config, type Result } from "../components/classroom";
import { isBox, rectangle } from "../components/layoutModel";
import { geometry } from "./geometry";
import { defaultAssignment } from "./seating";

const disclaimer =
  "Screening & planning tool only — uncalibrated geometric acoustics model with explicit uncertainty bands; not a substitute for ISO 3382 measurement or audiological assessment.";
const axes =
  "Metres from the front-left floor corner. X runs toward the back, Y toward the right and Z upward. Front/back use Y,Z. Left/right use X,Z. Ceiling uses X,Y. Each rectangle lists its lower and upper corners.";
const checklist = [
  "Verify dimensions, openings, desk positions and all marked aisle clearances on site.",
  "Confirm material prices, mounting requirements and suitability with school facilities staff.",
  "Keep exits, ventilation, lighting, sprinklers and boards clear. Have qualified staff review fire safety and overhead fixings.",
  "Confirm seating preferences privately with students. Recheck audibility and sightlines after changes.",
];
const caveats = [
  "Prices cover modeled surface area only. Allow separately for waste, curtain fullness, hardware, labour and local requirements.",
  "Estimated speech and decay ranges reflect simulated scenarios, not confidence intervals. Furniture scattering, diffraction and low-frequency modes are simplified or omitted.",
  "Ear orientation is a directional heuristic. A marked aisle does not certify wheelchair access.",
];
const money = (n: number) => "$" + n.toFixed(2);
const coord = (point: readonly number[]) => point.map((v) => String(+v.toFixed(5))).join(", ");
export function makePlan(config: Config, result?: Result, completed: number[] = []) {
  const input = build(config),
    g = geometry(input.room),
    custom = !isBox(config.layout, config.size);
  const optimized = custom ? undefined : result;
  const assignment = optimized?.assignment ?? defaultAssignment(input.students, input.seats);
  const prices = { ...defaultPrices, ...config.prices };
  const totals = new Map<Treatment, number>();
  const zones = Object.entries(optimized?.plan ?? {}).map(([key, material]) => {
    const zone = g.zones[+key];
    totals.set(material, (totals.get(material) ?? 0) + zone.area);
    return {
      id: zone.id,
      face: zone.face,
      material,
      name: treatments[material].name,
      area: zone.area,
      cost: zone.area * prices[material],
      parts: zone.parts,
    };
  });
  const shopping = Array.from(totals, ([material, area]) => ({
    material,
    name: treatments[material].name,
    area,
    unitPrice: prices[material],
    cost: area * prices[material],
  }));
  const seats = input.seats.map((s, i) => {
    const student = assignment.indexOf(i);
    return {
      id: config.layout ? String(i + 1) : label(i, config.cols),
      student: student < 0 ? null : student + 1,
      position: s.position,
      aisle: s.aisle,
      angle: s.angle ?? 0,
      kind: config.layout?.seats[i].kind ?? "desk",
    };
  });
  const estimates = optimized?.benchmarks
    .filter((b) => b.name === "original" || b.name === "roomtune")
    .map((b) => ({
      name: b.name === "original" ? "Before" : "After",
      rt60: b.midRT.range,
      meanU50: b.meanU50.range,
      worstFifthU50: b.worstU50.range,
    }));
  return {
    version: 1,
    title: custom
      ? "Custom layout only"
      : optimized
        ? "Installation plan"
        : "Current layout · no optimization",
    config,
    outline: config.layout?.outline ?? rectangle(config.size),
    teacher: input.teacher,
    teacherFurniture: config.layout?.teacher.kind ?? "lectern",
    seats,
    budget: config.budget,
    cost: optimized?.cost ?? null,
    shopping,
    zones,
    estimates,
    axes,
    checklist,
    completed,
    caveats: [
      ...caveats,
      ...(optimized?.truncated ? ["Some distant seats exceed the 80 ms image-source cutoff."] : []),
      ...(custom
        ? ["Irregular outline. No acoustic prediction, wall fixtures or treatment plan."]
        : []),
    ],
    disclaimer,
  };
}
export type Report = ReturnType<typeof makePlan>;
export function tables(p: Report) {
  const sections = [];
  if (p.estimates)
    sections.push({
      title: "Screening estimates · 26 held-out scenarios",
      headers: ["Room", "Mid RT60 (s)", "Mean U50 (dB)", "Lowest fifth U50 (dB)"],
      rows: p.estimates.map((b) => [
        b.name,
        interval(b.rt60, 2),
        interval(b.meanU50),
        interval(b.worstFifthU50),
      ]),
    });
  if (p.shopping.length) {
    sections.push({
      title: "Shopping list · estimated USD",
      headers: ["Material", "Area (m²)", "USD/m²", "Subtotal"],
      rows: p.shopping.map((m) => [m.name, m.area.toFixed(2), money(m.unitPrice), money(m.cost)]),
    });
    sections.push({
      title: "Treatment coordinates",
      headers: ["Zone", "Face", "Material", "Rectangles (m)"],
      rows: p.zones.map((z) => [
        String(z.id),
        z.face,
        z.name,
        z.parts
          .map((r) => "(" + coord(r.slice(0, 2)) + ") → (" + coord(r.slice(2)) + ")")
          .join(" / "),
      ]),
    });
  }
  if (!p.config.layout)
    sections.push({
      title: "Seat assignments · student numbers",
      headers: ["Row", ...Array.from({ length: p.config.cols }, (_, i) => String(i + 1))],
      rows: Array.from({ length: p.config.rows }, (_, i) => [
        String.fromCharCode(65 + i),
        ...p.seats
          .slice(i * p.config.cols, (i + 1) * p.config.cols)
          .map((s) => (s.student ? String(s.student) : "—")),
      ]),
    });
  sections.push({
    title: "Seat locations",
    headers: ["Seat", "Student", "X, Y (m)", "Furniture", "Rotation", "Aisle"],
    rows: p.seats.map((s) => [
      s.id,
      String(s.student ?? "—"),
      coord(s.position.slice(0, 2)),
      s.kind === "chair" ? "Chair" : "Desk",
      s.angle + "°",
      s.aisle ? "Yes" : "—",
    ]),
  });
  return sections;
}
export function overview(p: Report) {
  return [
    p.config.name +
      " · " +
      p.config.size.join(" × ") +
      " m · " +
      p.config.mode +
      " · " +
      p.config.count +
      " students",
    "Budget " +
      money(p.budget) +
      (p.cost === null
        ? " · Layout only"
        : " · Estimated spend " + money(p.cost) + (p.zones.length ? "" : " · No added treatment")),
    "Teacher (" +
      coord(p.teacher) +
      ") · " +
      p.teacherFurniture +
      " · " +
      (p.config.facingBoard ? "Facing board" : (p.config.layout?.teacher.angle ?? 0) + "° from +X"),
    "Floor outline " + p.outline.map((pt) => "(" + coord(pt) + ")").join(" → "),
    p.axes +
      " Seat rotation is clockwise from facing the front in the floor plan. JSON retains full coordinates.",
  ];
}
export function markdown(p: Report) {
  return (
    [
      "# RoomTune · " + p.title,
      ...overview(p),
      ...tables(p).flatMap((t) => [
        "## " + t.title,
        [t.headers, t.headers.map(() => "---"), ...t.rows]
          .map((r) => "| " + r.join(" | ") + " |")
          .join("\n"),
      ]),
      "## Site checklist",
      p.checklist.map((t, i) => (p.completed.includes(i) ? "- [x] " + t : "- [ ] " + t)).join("\n"),
      "## Limitations",
      ...p.caveats,
      "> " + p.disclaimer,
    ].join("\n\n") + "\n"
  );
}
