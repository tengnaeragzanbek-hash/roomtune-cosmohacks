import { it, expect } from "vitest";
import { encodeConfig, decodeConfig } from "../src/engine/share";
import { makePlan, markdown } from "../src/engine/exportPlan";
import { build, editable, presets } from "../src/components/classroom";
import { optimize } from "../src/engine/optimizer";
import { geometry } from "../src/engine/geometry";

it("round trips presets, prices, accessibility and edited furniture through deflate/base64url", async () => {
  const layout = editable(presets[0]);
  layout.teacher.kind = "table";
  layout.teacher.angle = 90;
  const configs = [...presets, { ...presets[0], layout, prices: { pet_felt_12mm: 9.25 } }];
  for (const c of configs) {
    const hash = await encodeConfig(c);
    expect(hash).toMatch(/^#cfg=[a-zA-Z0-9_-]+$/);
    expect(await decodeConfig(hash)).toEqual(c);
  }
});
it("rejects malformed, oversized and unsupported input", async () => {
  for (const hash of ["#cfg=???", "#cfg=abcd", "#cfg=" + "A".repeat(17000)])
    await expect(decodeConfig(hash)).rejects.toThrow();
  const bogus = { ...presets[0], size: [1, 2, 3] };
  for (const payload of [
    { version: 1, config: bogus },
    { version: 7, config: presets[0] },
    { version: 1, config: presets[0], padding: "a".repeat(50000) },
  ]) {
    const bytes = await new Response(
      new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer();
    await expect(
      decodeConfig("#cfg=" + Buffer.from(bytes).toString("base64url")),
    ).rejects.toThrow();
  }
});
it("exports actual zone parts, shopping totals, intervals and optimized seats", () => {
  const c = { ...presets[0], count: 4, rows: 2, cols: 2, prices: { pet_felt_12mm: 8.25 } };
  const input = build(c),
    result = optimize(input),
    report = makePlan(c, result),
    text = markdown(report);
  expect(report.cost).toBeGreaterThan(0);
  expect(report.shopping.reduce((s, r) => s + r.cost, 0)).toBeCloseTo(result.cost, 9);
  for (const z of report.zones) expect(z.parts).toEqual(geometry(input.room).zones[z.id].parts);
  expect(report.estimates?.[1].rt60).toEqual(result.benchmarks[4].midRT.range);
  expect(report.seats[result.assignment[2]]).toMatchObject({ student: 3, aisle: true });
  expect(text).toContain("Seat assignments");
  expect(text).toContain("- [ ]");
  expect(markdown(makePlan(c, result, [1]))).toContain("- [x] " + report.checklist[1]);
  expect(text).toContain("Screening & planning tool only");
  expect(JSON.parse(JSON.stringify(report)).config).toEqual(c);
});
it("keeps irregular layouts out of acoustic reports and preserves their corners", async () => {
  const layout = editable(presets[0]);
  layout.outline = [
    [0, 0],
    [9, 0],
    [9, 6.5],
    [0.35, 6.5],
    [0, 6],
  ];
  const c = { ...presets[0], layout };
  const p = makePlan(await decodeConfig(await encodeConfig(c)));
  expect(p.title).toContain("Custom layout");
  expect(p.outline).toEqual(layout.outline);
  expect(p.estimates).toBeUndefined();
  expect(p.cost).toBeNull();
  expect(markdown(p)).not.toContain("Shopping list");
});
