import { presets, type Config } from "../components/classroom";
import { conflicts, furnitureScale, validOutline, type Item } from "../components/layoutModel";
import { surfaces, treatments } from "../data/materials";

// Links are untrusted. Bound both compressed input and expanded JSON before
// letting a room reach geometry, WebGL or the optimizer.
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Invalid or unsupported RoomTune link");
}
function record(value: unknown, keys: string[]) {
  check(
    typeof value === "object" &&
      value !== null &&
      !Array.isArray(value) &&
      Object.keys(value).every((k) => keys.includes(k)),
  );
}
function number(n: number, min: number, max: number, integer = false) {
  check(Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)));
}
export function validate(c: Config) {
  record(c, [...Object.keys(presets[0]), "layout"]);
  check(presets.some((p) => p.name === c.name));
  check(Array.isArray(c.size) && c.size.length === 3);
  const [x, y, z] = c.size;
  number(x, 6, 14);
  number(y, 5, 10);
  number(z, 2.5, 5);
  number(c.rows, 2, 6, true);
  number(c.cols, 2, 6, true);
  number(c.windowSpan, 20, 98);
  number(c.budget, 0, 1000);
  check([0.4, 0.6].includes(c.target));
  for (const flag of [c.earHeuristic, c.facingBoard, c.street, c.hall])
    check(typeof flag === "boolean");
  for (const key of [c.wall, c.ceiling, c.floor])
    check(typeof key === "string" && Object.hasOwn(surfaces, key));
  check(["lecture", "group"].includes(c.mode) && ["light", "winter"].includes(c.clothing));
  check(["normal", "openWindow", "quiet", "group"].includes(c.background));
  check(
    ["none", "single", "double"].includes(c.window) && ["none", "back", "right"].includes(c.door),
  );
  check(["none", "white", "black"].includes(c.board) && ["none", "left", "right"].includes(c.hvac));
  record(
    c.prices,
    Object.keys(treatments).filter((k) => k !== "none"),
  );
  for (const cost of Object.values(c.prices)) number(cost, 0, 500);
  check(Array.isArray(c.profiles) && c.profiles.length <= 36);
  for (const s of c.profiles) {
    record(s, ["betterEar", "wheelchair", "preferFront"]);
    check(s.betterEar === undefined || ["left", "right", "both"].includes(s.betterEar));
    for (const flag of [s.wheelchair, s.preferFront])
      check(flag === undefined || typeof flag === "boolean");
  }
  function point(a: number[]) {
    check(Array.isArray(a) && a.length === 2);
    number(a[0], 0, x);
    number(a[1], 0, y);
  }
  function item(s: Item, kinds: string[]) {
    record(s, ["at", "angle", "kind", "aisle"]);
    check(kinds.includes(s.kind) && typeof s.aisle === "boolean");
    number(s.angle, 0, 359, true);
    point(s.at);
  }
  if (c.layout !== undefined) {
    const l = c.layout;
    record(l, ["outline", "teacher", "seats"]);
    check(Array.isArray(l.outline) && l.outline.length <= 128);
    l.outline.forEach(point);
    check(validOutline(l.outline));
    check(Array.isArray(l.seats) && l.seats.length > 0 && l.seats.length <= 36);
    item(l.teacher, ["lectern", "table", "standing"]);
    l.seats.forEach((s) => item(s, ["chair", "desk"]));
    const errors = conflicts(l, furnitureScale(c.size, c.rows, c.cols));
    check(!errors.outside.size && !errors.overlap.size);
  }
  number(c.count, 0, c.layout?.seats.length ?? c.rows * c.cols, true);
  return c;
}

export async function encodeConfig(config: Config) {
  const json = JSON.stringify({ version: 1, config: validate(config) });
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return (
    "#cfg=" +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}

export async function decodeConfig(hash: string): Promise<Config> {
  check(hash.length <= 16384 && /^#cfg=[a-zA-Z0-9_-]+$/.test(hash));
  const data = atob(hash.slice(5).replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(data, (c) => c.charCodeAt(0));
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0,
    json = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 32768) {
      await reader.cancel();
      throw new Error("Room too large");
    }
    json += decoder.decode(value, { stream: true });
  }
  const payload = JSON.parse(json + decoder.decode());
  check(payload?.version === 1);
  return validate(payload.config);
}
