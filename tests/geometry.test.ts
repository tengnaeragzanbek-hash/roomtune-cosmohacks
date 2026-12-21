import { expect, it } from "vitest";
import { geometry, faces, type Room } from "../src/engine/geometry";

const room: Room = {
  size: [9, 6.5, 3.2],
  openings: [
    { face: "left", kind: "window", rect: [1, 0.9, 7, 2.6] },
    { face: "front", kind: "board", rect: [1, 1, 5, 2.5] },
    { face: "back", kind: "door", rect: [2, 0, 3, 2.1] },
  ],
};
const g = geometry(room);
it("partitions each face exactly and maintains macro dimensions", () => {
  const areas = [20.8, 20.8, 28.8, 28.8, 58.5, 58.5];
  faces.forEach((face, i) => {
    const zones = g.zones.filter((z) => z.face === face);
    expect(zones.reduce((s, z) => s + z.area, 0)).toBeCloseTo(areas[i], 10);
    for (const zone of zones)
      for (const [a, b, c, d] of zone.parts) {
        expect(g.at(face, (a + c) / 2, (b + d) / 2)).toBe(zone.id);
        if (face === "ceiling") expect(Math.min(c - a, d - b)).toBeGreaterThanOrEqual(1.2);
      }
  });
  expect(g.zones.filter((z) => z.allowed.length > 1)).toHaveLength(32);
});
it("locks excluded surfaces and limits curtains and clouds", () => {
  for (const id of [
    g.at("floor", 1, 2),
    g.at("front", 2, 2.4),
    g.at("back", 2.5, 1),
    g.at("right", 2, 0.5),
  ])
    expect(g.zones[id].allowed).toEqual(["none"]);
  expect(g.zones[g.at("left", 3, 2)].allowed).toEqual(["none", "thick_curtain"]);
  expect(g.zones[g.at("right", 3, 2)].allowed).not.toContain("ceiling_cloud");
  expect(g.zones[g.at("ceiling", 3, 2)].allowed).toContain("ceiling_cloud");
});
it("keeps the ceiling grid coarse in a smaller room", () => {
  const small = geometry({ size: [4, 3.5, 2.8] });
  expect(small.zones.filter((z) => z.face === "ceiling")).toHaveLength(6);
  expect(small.zones.filter((z) => z.allowed.length > 1)).toHaveLength(24);
});
it("rejects overlapping openings and excessively fine grids", () => {
  expect(() => geometry({ ...room, openings: [...room.openings!, room.openings![0]] })).toThrow();
  expect(() =>
    geometry({ ...room, grid: { ceiling: [7, 5], side: 6, front: 3, back: 4 } }),
  ).toThrow();
});
