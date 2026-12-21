import { speechBands, type Band } from "../data/materials";
import {
  prepare,
  shares,
  noiseLevels,
  backgroundShape,
  type Plan,
  type Scenario,
} from "./acoustics";
import { geometry, type Vec } from "./geometry";
import { unfold, speed } from "./paths";
import type { Request } from "./optimizer";
import { random } from "./treatments";

const bands = [0, 1, 2, 3] as const;
type Samples = Float32Array;
export function energy(x: Samples, start = 0, end = x.length) {
  let sum = 0;
  for (let i = start; i < end; i++) sum += x[i] * x[i];
  return sum;
}
function scale(x: Samples, target: number, start = 0, end = x.length) {
  const e = energy(x, start, end);
  if (!e) return;
  const gain = Math.sqrt(target / e);
  for (let i = start; i < end; i++) x[i] *= gain;
}
export function tap(x: Samples, time: number, amplitude: number) {
  const i = Math.floor(time),
    f = time - i;
  if (i >= 0 && i < x.length) x[i] += amplitude * (1 - f);
  if (i >= 0 && i + 1 < x.length) x[i + 1] += amplitude * f;
}

// Constant-peak biquad, approximate octave bandwidth. All filters start at rest.
function filter(x: Samples, hz: number, rate: number) {
  const w = (2 * Math.PI * hz) / rate,
    a = Math.sin(w) / Math.sqrt(2);
  const c = a / (1 + a),
    d = (2 * Math.cos(w)) / (1 + a),
    e = (a - 1) / (1 + a);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i],
      out = c * (v - x2) + d * y1 + e * y2;
    x[i] = out;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = out;
  }
}
function gaussian(seed: number) {
  const rng = random(seed);
  return () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}
function diffuse(
  length: number,
  start: number,
  rate: number,
  rt: number,
  hz: number,
  seed: number,
) {
  const data = new Float32Array(length),
    noise = gaussian(seed);
  for (let i = start; i < length; i++) data[i] = noise();
  filter(data, hz, rate);
  const step = Math.exp(-Math.log(1000) / (rt * rate));
  let envelope = 1;
  for (let i = start; i < length; i++) {
    data[i] *= envelope;
    envelope *= step;
  }
  return data;
}
export function facing(input: Request): Vec {
  const angle = input.facingBoard ? Math.PI : ((input.teacherAngle ?? 0) * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle), 0];
}

// Unit source at 1 m. Keep all image arrivals out to 80 ms. The post-50 ms
// spikes share one energy budget with the diffuse tail to avoid double counting.
export function impulse(input: Request, index: number, plan: Plan, rate: number) {
  const g = geometry(input.room),
    seat = input.seats[index].position;
  const scenario: Scenario = { ...input.scenario, students: input.students.length };
  const model = prepare(g, scenario),
    field = model.field(plan);
  const paths = unfold(g, input.teacher, seat, facing(input)),
    receiver = model.compile(paths, seat);
  const directTime = paths.direct / speed;
  const length = Math.round(2 * rate),
    split = Math.ceil((directTime + 0.05) * rate);
  const response = new Float32Array(length);
  const perBand = bands.map((b) => {
    const x = new Float32Array(length),
      t = field.tails[b];
    const direct =
      (paths.directGain * Math.exp(-(scenario.air?.[b] ?? 0) * paths.direct)) / paths.direct ** 2;
    tap(x, directTime * rate, Math.sqrt(direct));
    let early = direct,
      latePaths = 0;
    for (let i = 0; i < paths.dist.length; i++) {
      const intensity = receiver.intensity(i, b, field);
      tap(x, paths.tArr[i] * rate, Math.sqrt(intensity));
      if (paths.tArr[i] <= directTime + 0.05) early += intensity;
      else latePaths += intensity;
    }
    filter(x, speechBands[b], rate);
    scale(x, early, 0, split);
    const reserved = Math.min(t.late, latePaths);
    scale(x, reserved, split);
    const tail = diffuse(length, split, rate, t.ap, speechBands[b], 721 + b);
    scale(tail, t.late - reserved, split);
    for (let i = split; i < length; i++) x[i] += tail[i];
    scale(x, t.late, split);
    for (let i = 0; i < length; i++) response[i] += x[i] * Math.sqrt(shares.speech[b]);
    return x;
  });
  return { response, perBand, field, split, seat, scenario, truncated: receiver.truncated };
}

function buffer(ctx: BaseAudioContext, x: Samples) {
  const b = ctx.createBuffer(1, x.length, ctx.sampleRate);
  b.getChannelData(0).set(x);
  return b;
}
export function convolve(ctx: BaseAudioContext, dry: AudioBuffer, rir: AudioBuffer) {
  const node = ctx.createConvolver();
  node.normalize = false;
  node.buffer = rir;
  const source = ctx.createBufferSource();
  source.buffer = dry;
  source.connect(node).connect(ctx.destination);
  source.start();
}
export function pulses(rate: number) {
  const out = new Float32Array(rate * 6);
  const pitches = [171, 209, 186, 238, 190, 164, 218, 192];
  for (let i = 0; i < out.length; i++) {
    const time = i / rate,
      n = Math.floor(time * 3),
      t = time - n / 3;
    if (n % 6 === 5 || t > 0.21) continue;
    const phase = 2 * Math.PI * pitches[n % 8] * t;
    const env = Math.sin((Math.PI * t) / 0.21) ** 2;
    for (let k = 2; k <= 20; k++) out[i] += (env * Math.sin(k * phase)) / Math.sqrt(k);
  }
  return out;
}
export async function loadDry(ctx: AudioContext, file?: File) {
  if (file || process.env.NEXT_PUBLIC_DRY_SPEECH === "yes") {
    try {
      const bytes = file
        ? await file.arrayBuffer()
        : await (await fetch("/audio/dry-speech.wav")).arrayBuffer();
      const decoded = await ctx.decodeAudioData(bytes);
      const audio = new Float32Array(Math.min(decoded.length, ctx.sampleRate * 10));
      for (let c = 0; c < decoded.numberOfChannels; c++) {
        const ch = decoded.getChannelData(c);
        for (let i = 0; i < audio.length; i++) audio[i] += ch[i] / decoded.numberOfChannels;
      }
      if (energy(audio) > 1e-8) return { audio, name: file?.name ?? "Dry speech" };
    } catch {
      /* Missing, silent or unsupported audio falls through to the built-in pulse. */
    }
  }
  return {
    audio: pulses(ctx.sampleRate),
    name: file ? "Unreadable clip · synthetic pulses" : "Synthetic pulses",
  };
}

// Synthesized background is already a room level. Each local source has a
// separate direct delay and diffuse response, referenced to the teacher at 1 m.
function addNoise(ctx: OfflineAudioContext, room: ReturnType<typeof impulse>, duration: number) {
  const { scenario, field, seat } = room,
    rate = ctx.sampleRate;
  const relative = (db: number) =>
    10 ** ((db + (scenario.noiseOffset ?? 0) - (scenario.teacherDb ?? 63)) / 20);
  const { background } = scenario;
  const noise = gaussian(40);
  const floor = new Float32Array(duration);
  for (const b of bands) {
    const part = Float32Array.from({ length: duration }, noise);
    filter(part, speechBands[b], rate);
    scale(part, duration * shares[backgroundShape[background]][b]);
    for (let i = 0; i < duration; i++) floor[i] += part[i] * relative(noiseLevels[background]);
  }
  const bg = ctx.createBufferSource();
  bg.buffer = buffer(ctx, floor);
  bg.connect(ctx.destination);
  bg.start();
  for (const [j, source] of (scenario.sources ?? []).entries()) {
    const d = Math.max(0.1, Math.hypot(...seat.map((v, i) => v - source.position[i])));
    const start = Math.ceil((d / speed) * rate);
    const impulse = new Float32Array(room.response.length);
    for (const b of bands) {
      const t = field.tails[b],
        part = diffuse(impulse.length, start + 1, rate, t.ap, speechBands[b], 500 + j * 9 + b);
      scale(part, t.diffuse);
      const direct = new Float32Array(impulse.length);
      tap(direct, (d / speed) * rate, 1);
      filter(direct, speechBands[b], rate);
      scale(direct, 1 / d ** 2);
      for (let i = 0; i < part.length; i++)
        impulse[i] += (part[i] + direct[i]) * Math.sqrt(shares[source.kind][b]);
    }
    const dry = Float32Array.from({ length: duration }, gaussian(98 + j));
    for (let i = 0; i < dry.length; i++) {
      const t = i / rate;
      dry[i] *=
        source.kind === "hvac"
          ? 1
          : source.kind === "window"
            ? 0.8 + 0.45 * Math.sin(2.8 * t)
            : 0.35 + 1.5 * Math.max(0, Math.sin(4 * t)) ** 4;
    }
    scale(dry, duration * relative(source.dbAt1m) ** 2);
    convolve(ctx, buffer(ctx, dry), buffer(ctx, impulse));
  }
}

export async function render(
  input: Request,
  index: number,
  plan: Plan,
  rate: number,
  dry: Samples,
  noise: boolean,
) {
  const room = impulse(input, index, plan, rate);
  const ctx = new OfflineAudioContext(1, dry.length + room.response.length, rate);
  const speech = dry.slice();
  scale(speech, speech.length);
  convolve(ctx, buffer(ctx, speech), buffer(ctx, room.response));
  if (noise) addNoise(ctx, room, speech.length);
  const out = await ctx.startRendering();
  const x = out.getChannelData(0);
  const fade = Math.round(rate * 0.015);
  for (let i = 0; i < fade; i++) {
    x[i] *= i / fade;
    x[x.length - 1 - i] *= i / fade;
  }
  return out;
}

// Shared peak ceiling prevents clipping. Matched playback also equalizes
// the full rendered RMS, including any noise selected by the listener.
export function gains(samples: Samples[], matched: boolean) {
  const levels = samples.map((x) => Math.sqrt(energy(x) / x.length));
  const lowest = Math.min(...levels);
  const factors = levels.map((level) => (matched && level ? lowest / level : 1));
  let peak = 0;
  samples.forEach((x, j) => {
    for (const v of x) peak = Math.max(peak, Math.abs(v) * factors[j]);
  });
  const common = Math.min(0.09 / Math.max(...levels, 1e-8), 0.65 / Math.max(peak, 1e-8));
  return factors.map((f) => common * f);
}
