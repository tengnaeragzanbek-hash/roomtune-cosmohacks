// Optional offline adapter for Node 24. No app or build changes.
import { root } from "./engine_root.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const {geometry, faces} = await import(new URL("engine/geometry.ts", root));
const {unfold, speed} = await import(new URL("engine/paths.ts", root));
const {prepare, decay} = await import(new URL("engine/acoustics.ts", root));
const {speechBands, surfaces} = await import(new URL("data/materials.ts", root));
export function fixture({room_m:size, source_m:src, receiver_m:mic}, revision) {
  const g = geometry({size, surfaces:Object.fromEntries(faces.map(f => [f,"concrete"]))});
  const p = unfold(g, src, mic, [1,0,0], 0);
  const model = prepare(g, {students:0, clothing:"light", background:"quiet", air:[0,0,0,0]});
  const f = model.field(), r = model.compile(p,mic);
  if (r.truncated || g.zones.some(z => z.surface !== "concrete")) throw Error("Fixture changed");
  const events = [];
  for (let i=0; i<p.dist.length; i++) {
    const delay_ms = 1000 * (p.tArr[i] - p.direct/speed);
    if (delay_ms <= 50) events.push({
      delay_ms, energy: speechBands.map((_,b) => r.intensity(i,b,f) * p.direct**2 / p.directGain)
    });
  }
  return {
    origin:"RoomTune TypeScript", revision,
    room_m:size, source_m:src, receiver_m:mic, speed_m_s:speed, bands_hz:speechBands,
    alpha:surfaces.concrete.alpha.slice(2), direct_ms:1000*p.direct/speed, events,
    tail_s:decay(size,[0.05,0.05,0.35],0)
  };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[5] || new URL("./examples/room.json", import.meta.url);
  const data = fixture(JSON.parse(readFileSync(path, "utf8")), process.argv[3] || "local working tree");
  writeFileSync(process.argv[4] || "engine.json", JSON.stringify(data,null,2)+"\n");
  console.log(data.events.length, "reflections", data.tail_s);
}
