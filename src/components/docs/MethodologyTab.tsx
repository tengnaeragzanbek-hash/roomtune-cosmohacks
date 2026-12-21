"use client";

/**
 * MethodologyTab.tsx
 * RoomTune — "How it works" / methodology tab.
 *
 * Standalone: no props, no API calls, no external dependencies beyond React + Tailwind.
 * Only local state is used (which accordion items are open).
 *
 * Worked example numbers (9.0 x 6.5 x 3.2 m bare concrete room, ceiling-only treatment,
 * alpha_x = alpha_y = 0.05, alpha_z = 0.35 averaged over floor + ceiling) were recomputed
 * from the textbook formulas: Eyring 0.584 s, Arau-Puchades 0.859 s, Fitzroy 1.422 s.
 */

import { useState, type ReactNode } from "react";

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function SectionHeading({ id, eyebrow, children }: { id: string; eyebrow: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-sky-800">{eyebrow}</p>
      <h2 id={id} className="mt-1 text-xl font-semibold text-slate-900 sm:text-2xl">
        {children}
      </h2>
    </div>
  );
}

function Accordion({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = `${id}-panel`;
  const buttonId = `${id}-button`;
  return (
    <div className="rounded-lg border border-slate-300 bg-white">
      <h3>
        <button
          id={buttonId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-start justify-between gap-4 rounded-lg px-4 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2"
        >
          <span>
            <span className="block font-semibold text-slate-900">{title}</span>
            <span className="mt-0.5 block text-sm text-slate-600">{summary}</span>
          </span>
          <span
            aria-hidden="true"
            className={`mt-1 inline-block shrink-0 text-slate-500 transition-transform ${open ? "rotate-45" : ""}`}
          >
            +
          </span>
        </button>
      </h3>
      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        hidden={!open}
        className="border-t border-slate-200 px-4 py-4 text-sm leading-relaxed text-slate-700"
      >
        {children}
      </div>
    </div>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return (
    <code className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-800">
      {children}
    </code>
  );
}

/* ------------------------------------------------------------------ */
/* Content data                                                        */
/* ------------------------------------------------------------------ */

const STEPS: { n: number; title: string; plain: string; detail: string }[] = [
  {
    n: 1,
    title: "Split the room into macro zones",
    plain:
      "Walls and ceiling are divided into 24–40 large zones, each at least 1.2 m across, so every zone is big enough to hold a real acoustic panel.",
    detail:
      "Tiny squares look precise but break the physics: at speech frequencies (wavelengths of roughly 0.3–1.4 m) a 10 cm patch does not behave like a separate absorber. Big zones keep the model honest and the shopping list practical.",
  },
  {
    n: 2,
    title: "Model early reflections and axis-by-axis decay",
    plain:
      "RoomTune estimates the first, helpful reflections that reach each seat, then estimates how long the echo lingers along each direction of the room separately.",
    detail:
      "Early reflections (first ~50 ms) come from an image-source model. Late decay uses Arau-Puchades, which keeps the side-to-side (x), front-to-back (y) and floor-to-ceiling (z) directions apart, so a treated ceiling cannot hide two bare, parallel walls.",
  },
  {
    n: 3,
    title: "Optimise panels and seating within a budget",
    plain:
      "An optimiser picks which zones to treat and where students sit, staying under your budget and respecting accessibility needs.",
    detail:
      "It aims for good speech clarity (U50) across many plausible versions of the room (materials and occupancy vary), not just one perfect guess. Seating respects better-ear preferences, a clear wheelchair aisle, and distance from noise sources like an open street window or HVAC unit.",
  },
  {
    n: 4,
    title: "Listen to Before vs. After in your browser",
    plain:
      "Put on headphones and hear the same voice in the current room and in the improved room.",
    detail:
      "A dry speech recording is convolved with a simulated room impulse response plus the chosen noise scenario using the Web Audio API. It is an illustration of the predicted change, not a recording of your room.",
  },
];

const METRICS: { id: string; name: string; full: string; plain: string; good: string }[] = [
  {
    id: "rt60",
    name: "RT60",
    full: "Reverberation time",
    plain:
      "How many seconds it takes for a sound to fade away (by 60 dB, about a millionth of its energy) after it stops. Long RT60 means words smear into each other.",
    good: "Classroom target: about 0.6 s or less (see reference targets below).",
  },
  {
    id: "u50",
    name: "U50",
    full: "Useful-to-detrimental ratio (50 ms)",
    plain:
      "RoomTune's main score. It compares the helpful sound arriving in the first 50 ms against everything that hurts understanding: late echo plus background noise. Higher is better.",
    good: "Higher dB is better. Shown as a range, because the inputs are uncertain.",
  },
  {
    id: "c50",
    name: "C50",
    full: "Clarity (50 ms)",
    plain:
      "Like U50 but ignoring background noise: early sound versus late echo only. Useful for seeing whether the room itself, not the noise, is the problem.",
    good: "Higher dB is better; positive values mean early sound dominates.",
  },
  {
    id: "drr",
    name: "DRR",
    full: "Direct-to-reverberant ratio",
    plain:
      "How loud the teacher's voice is when it arrives straight at a seat, compared with the reflected, echoey sound. It drops as you move further from the teacher.",
    good: "Higher dB is better; it helps explain why back-row seats are harder.",
  },
  {
    id: "schroeder",
    name: "Schroeder frequency",
    full: "f_s = 2000 · √(T60 / V)",
    plain:
      "Below this frequency, sound in a room behaves like a few big standing waves rather than many bouncing rays, so ray-style models get unreliable. RoomTune treats results below roughly 3 × f_s as approximate.",
    good: "For a typical classroom 3 × f_s is about 340–540 Hz, so optimisation focuses on 500–4000 Hz, where most speech consonants live.",
  },
  {
    id: "sti",
    name: "Scenario MTF-STI estimate",
    full: "Uncalibrated speech transmission estimate",
    plain:
      "A rough, model-based estimate of the Speech Transmission Index for the chosen scenario. It is not a measured STI and is never presented as one.",
    good: "Shown as a labelled range for comparison between Before and After only.",
  },
];

/* ------------------------------------------------------------------ */
/* Ceiling-only trap callout                                           */
/* ------------------------------------------------------------------ */

const TRAP_RESULTS = [
  {
    model: "Eyring (whole-room average)",
    value: 0.58,
    verdict: "Looks like a PASS",
    note: "Averages the absorbent ceiling with the bare walls, so the walls' problem disappears.",
    tone: "amber" as const,
  },
  {
    model: "Arau-Puchades (x / y / z kept apart)",
    value: 0.86,
    verdict: "FAIL",
    note: "Sees that sound bouncing sideways between bare parallel walls still lingers.",
    tone: "red" as const,
  },
  {
    model: "Fitzroy (pessimistic bound)",
    value: 1.42,
    verdict: "FAIL",
    note: "Weights the least-treated direction heavily; a worst-case check.",
    tone: "red" as const,
  },
];

const TARGET_S = 0.6;
const SCALE_MAX_S = 1.6;

function CeilingOnlyTrap() {
  return (
    <section
      aria-labelledby="trap-heading"
      className="rounded-xl border-2 border-amber-500 bg-amber-50 p-5 sm:p-6"
    >
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-900">Why simple calculators mislead</p>
      <h2 id="trap-heading" className="mt-1 text-xl font-semibold text-slate-900">
        The Ceiling-Only Trap
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-800">
        Take a bare concrete classroom, <strong>9.0 × 6.5 × 3.2 m</strong>, and put absorbent tiles on the
        ceiling only. The walls stay bare (<Formula>α_x = α_y = 0.05</Formula>), while floor + ceiling together
        average <Formula>α_z = 0.35</Formula>. Three standard formulas give three very different answers against
        the <strong>0.6 s</strong> classroom guideline:
      </p>

      <ul className="mt-5 space-y-4" aria-label="Reverberation time predicted by each model">
        {TRAP_RESULTS.map((r) => {
          const pct = Math.min(100, (r.value / SCALE_MAX_S) * 100);
          const bar = r.tone === "amber" ? "bg-amber-500" : "bg-red-700";
          const badge =
            r.tone === "amber"
              ? "border-amber-700 bg-white text-amber-900"
              : "border-red-800 bg-white text-red-800";
          return (
            <li key={r.model}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium text-slate-900">{r.model}</span>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-lg font-semibold text-slate-900">≈ {r.value.toFixed(2)} s</span>
                  <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${badge}`}>{r.verdict}</span>
                </span>
              </div>
              <div className="relative mt-1.5 h-3 w-full rounded bg-white ring-1 ring-slate-300" aria-hidden="true">
                <div className={`h-3 rounded ${bar}`} style={{ width: `${pct}%` }} />
                <div
                  className="absolute -top-1 h-5 w-0.5 bg-slate-900"
                  style={{ left: `${(TARGET_S / SCALE_MAX_S) * 100}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-slate-700">{r.note}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-slate-600" aria-hidden="true">
        Black line = 0.6 s guideline. Scale 0–{SCALE_MAX_S} s.
      </p>

      <div className="mt-5 rounded-lg border border-amber-300 bg-white p-4 text-sm leading-relaxed text-slate-800">
        <strong>Takeaway:</strong> a single whole-room average can approve a room where speech still echoes
        side-to-side. RoomTune reports the axis-aware estimate and shows the spread between models as part of
        its uncertainty band, so a plan only &ldquo;passes&rdquo; when it passes robustly.
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Main component                                                      */
/* ------------------------------------------------------------------ */

export default function MethodologyTab() {
  const [openSteps, setOpenSteps] = useState<Record<number, boolean>>({});
  const [openMetric, setOpenMetric] = useState<string | null>("u50");

  const toggleStep = (n: number) => setOpenSteps((s) => ({ ...s, [n]: !s[n] }));

  return (
    <article
      className="mx-auto max-w-5xl space-y-10 bg-slate-50 px-4 py-8 text-slate-900 sm:px-8"
      style={{
        backgroundImage:
          "linear-gradient(rgba(15,23,42,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.035) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      {/* Header */}
      <header className="border-b border-slate-300 pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-sky-800">Methodology</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">How RoomTune works</h1>
        <p className="mt-3 max-w-3xl leading-relaxed text-slate-700">
          RoomTune is a free, browser-only screening and planning tool for classroom acoustics. It estimates how
          clearly speech will be understood in a room, then suggests where acoustic panels and which seating
          arrangement would help most, within a budget. Everything runs on your device: no server, no account,
          no data uploaded.
        </p>
        <p className="mt-3 inline-block rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700">
          Results are <strong>estimates with ranges</strong>, never single exact numbers.
        </p>
      </header>

      {/* 4 steps */}
      <section aria-labelledby="steps-heading">
        <SectionHeading id="steps-heading" eyebrow="The pipeline">
          Four steps, from room to plan
        </SectionHeading>
        <ol className="grid gap-4 md:grid-cols-2">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-xl border border-slate-300 bg-white p-5">
              <div className="flex items-start gap-3">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-sky-800 font-mono text-sm font-bold text-sky-900"
                  aria-hidden="true"
                >
                  {s.n}
                </span>
                <div>
                  <h3 className="font-semibold text-slate-900">
                    <span className="sr-only">Step {s.n}: </span>
                    {s.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{s.plain}</p>
                  <button
                    type="button"
                    onClick={() => toggleStep(s.n)}
                    aria-expanded={!!openSteps[s.n]}
                    aria-controls={`step-${s.n}-detail`}
                    className="mt-2 text-sm font-medium text-sky-800 underline underline-offset-2 hover:text-sky-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-700"
                  >
                    {openSteps[s.n] ? "Hide the technical detail" : "Show the technical detail"}
                  </button>
                  <p
                    id={`step-${s.n}-detail`}
                    hidden={!openSteps[s.n]}
                    className="mt-2 border-l-2 border-sky-700 pl-3 text-sm leading-relaxed text-slate-700"
                  >
                    {s.detail}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Trap */}
      <CeilingOnlyTrap />

      {/* Metrics */}
      <section aria-labelledby="metrics-heading">
        <SectionHeading id="metrics-heading" eyebrow="Plain-English glossary">
          What the numbers mean
        </SectionHeading>
        <div className="space-y-2">
          {METRICS.map((m) => (
            <Accordion
              key={m.id}
              id={`metric-${m.id}`}
              title={m.name}
              summary={m.full}
              open={openMetric === m.id}
              onToggle={() => setOpenMetric((cur) => (cur === m.id ? null : m.id))}
            >
              <p>{m.plain}</p>
              <p className="mt-2 text-slate-600">
                <span className="font-semibold text-slate-800">How to read it: </span>
                {m.good}
              </p>
            </Accordion>
          ))}
        </div>
      </section>

      {/* Reference targets */}
      <section aria-labelledby="targets-heading">
        <SectionHeading id="targets-heading" eyebrow="What we compare against">
          Reference targets
        </SectionHeading>
        <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Classroom acoustic reference targets used by RoomTune</caption>
            <thead className="bg-slate-100 text-slate-800">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Guideline</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Reverberation (RT60)</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Background noise</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              <tr>
                <th scope="row" className="px-4 py-2.5 font-medium text-slate-900">
                  ANSI/ASA S12.60 (USA)
                </th>
                <td className="px-4 py-2.5">≤ 0.6 s for core classrooms up to 283 m³ (0.7 s up to 566 m³)</td>
                <td className="px-4 py-2.5">≤ 35 dBA, unoccupied</td>
              </tr>
              <tr>
                <th scope="row" className="px-4 py-2.5 font-medium text-slate-900">
                  BB93 (UK)
                </th>
                <td className="px-4 py-2.5">About 0.6 s for many teaching rooms (varies by room type)</td>
                <td className="px-4 py-2.5">About 35 dB L<sub>Aeq,30min</sub> for new-build classrooms</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          RoomTune uses ~0.6 s and ~35 dBA as simple planning targets. Check the current edition of the standard
          that applies to your school before making formal decisions.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {[
            { label: "Quiet", db: 35 },
            { label: "Normal", db: 42 },
            { label: "Open window", db: 52 },
            { label: "Group work", db: 58 },
          ].map((n) => (
            <div key={n.label} className="rounded-lg border border-slate-300 bg-white p-3 text-center">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-600">{n.label}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900">{n.db} dBA</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-600">Built-in noise scenarios you can choose from.</p>
      </section>

      {/* Limitations */}
      <section
        aria-labelledby="limits-heading"
        className="rounded-xl border-2 border-slate-700 bg-white p-5 sm:p-6"
      >
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-700">Read before you rely on it</p>
        <h2 id="limits-heading" className="mt-1 text-xl font-semibold text-slate-900">
          Scientific limitations &amp; screening disclaimer
        </h2>
        <p className="mt-3 rounded-md bg-slate-900 px-4 py-3 text-sm font-medium leading-relaxed text-white">
          Screening &amp; planning tool only — uncalibrated geometric acoustics model with explicit uncertainty
          bands; not a substitute for ISO 3382 measurement or audiological assessment.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          <li>
            <strong>Uncalibrated.</strong> RoomTune does not use a measurement microphone. Material absorption
            values come from typical published ranges, and real surfaces vary.
          </li>
          <li>
            <strong>Geometric model.</strong> Ray- and image-based acoustics are approximate below roughly 3 × the
            Schroeder frequency (about 340–540 Hz in a typical classroom). Low-frequency boom and room modes are
            not predicted reliably.
          </li>
          <li>
            <strong>Simple room shapes.</strong> The model assumes a box-shaped room. Unusual shapes, curved
            surfaces, open-plan spaces and heavy furniture add error.
          </li>
          <li>
            <strong>Ranges, not certainties.</strong> Every result is shown with an uncertainty band. Different
            standard formulas can disagree (see the Ceiling-Only Trap), and we show that disagreement rather than
            hiding it.
          </li>
          <li>
            <strong>The STI figure is an estimate.</strong> It is a scenario-based model estimate, not a measured
            Speech Transmission Index.
          </li>
          <li>
            <strong>Not medical advice.</strong> Seating suggestions for students with hearing differences are
            practical starting points. They do not replace advice from an audiologist, teacher of the deaf, or the
            student and their family.
          </li>
          <li>
            <strong>No certification.</strong> RoomTune has not been certified or clinically validated. The team&apos;s
            validation checks, with their error bars, are published in the project README.
          </li>
        </ul>
        <p className="mt-4 text-sm text-slate-700">
          For formal decisions, building works or compliance, have the room measured to ISO 3382-2 by a qualified
          acoustician.
        </p>
      </section>
    </article>
  );
}
