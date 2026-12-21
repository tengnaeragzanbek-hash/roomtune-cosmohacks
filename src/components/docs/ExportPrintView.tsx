"use client";

/**
 * ExportPrintView.tsx
 * RoomTune — one-page printable classroom improvement plan.
 *
 * Standalone: React + Tailwind only. Pure presentational component — pass real data in via
 * `PrintPlanProps`. Teachers press Ctrl+P / Cmd+P and "Save as PDF" (A4 or Letter, portrait).
 *
 * For local testing only:
 *   import ExportPrintView, { EXAMPLE_PRINT_PLAN } from "@/components/docs/ExportPrintView";
 *   <ExportPrintView {...EXAMPLE_PRINT_PLAN} />
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** A value with an uncertainty band. `mid` is the central estimate. */
export interface Range {
  low: number;
  mid: number;
  high: number;
}

export type Occupancy = "empty" | "light" | "winterCoats";

export type NoiseScenario = "quiet35" | "normal42" | "openWindow52" | "group58";

export type Surface = "ceiling" | "frontWall" | "backWall" | "leftWall" | "rightWall";

export type SeatTag = "L-ear" | "R-ear" | "wheelchair";

export interface PanelRecommendation {
  /** Macro-zone ID as shown in the 3D view, e.g. "C-03" */
  zoneId: string;
  surface: Surface;
  /** Material / product description, e.g. "50 mm mineral-wool panel" */
  material: string;
  areaM2: number;
  cost: number;
}

export interface SeatAssignment {
  /** Seat label as shown on the seating plan, e.g. "B2" */
  seatId: string;
  /** Short description, e.g. "Row 2, left of centre" */
  position: string;
  tags: SeatTag[];
  /** Optional per-seat U50 range after treatment, in dB */
  u50AfterDb?: Range;
  note?: string;
}

export interface PrintPlanProps {
  room: {
    name: string;
    lengthM: number;
    widthM: number;
    heightM: number;
  };
  occupancy: Occupancy;
  noiseScenario: NoiseScenario;
  budget: {
    used: number;
    limit: number;
    /** ISO 4217 code used for formatting, e.g. "KZT", "USD". Default "USD". */
    currency?: string;
  };
  rt60: { before: Range; after: Range };
  /** Room-average U50 in dB */
  u50: { before: Range; after: Range };
  panels: PanelRecommendation[];
  seating: SeatAssignment[];
  /** Plan generation date, ISO string. Default: today. */
  generatedAt?: string;
  /** Share link (with #cfg=...) so the plan can be reopened. Optional. */
  shareUrl?: string;
  /** RT60 target in seconds. Default 0.6. */
  targetRt60?: number;
  /** Overrides the standard disclaimer text (normally leave unset). */
  disclaimer?: string;
}

/* ------------------------------------------------------------------ */
/* Labels & helpers                                                    */
/* ------------------------------------------------------------------ */

export const DEFAULT_DISCLAIMER =
  "Screening & planning tool only — uncalibrated geometric acoustics model with explicit uncertainty bands; not a substitute for ISO 3382 measurement or audiological assessment.";

const OCCUPANCY_LABEL: Record<Occupancy, string> = {
  empty: "Empty room",
  light: "Students, light clothing",
  winterCoats: "Students, winter coats",
};

const NOISE_LABEL: Record<NoiseScenario, string> = {
  quiet35: "Quiet (35 dBA)",
  normal42: "Normal (42 dBA)",
  openWindow52: "Open window (52 dBA)",
  group58: "Group work (58 dBA)",
};

const SURFACE_LABEL: Record<Surface, string> = {
  ceiling: "Ceiling",
  frontWall: "Front wall",
  backWall: "Back wall",
  leftWall: "Left wall",
  rightWall: "Right wall",
};

const TAG_LABEL: Record<SeatTag, string> = {
  "L-ear": "Better left ear",
  "R-ear": "Better right ear",
  wheelchair: "Wheelchair access",
};

function money(value: number, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${Math.round(value).toLocaleString("en-US")} ${currency}`;
  }
}

function fmtRange(r: Range, digits: number, unit: string) {
  return `${r.mid.toFixed(digits)} ${unit} (${r.low.toFixed(digits)}–${r.high.toFixed(digits)})`;
}

function fmtDate(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
}

type Verdict = "meets" | "borderline" | "above";

function rtVerdict(r: Range, target: number): Verdict {
  if (r.high <= target) return "meets";
  if (r.low <= target) return "borderline";
  return "above";
}

const VERDICT_STYLE: Record<Verdict, { label: string; cls: string }> = {
  meets: { label: "Meets target across range", cls: "border-emerald-800 text-emerald-900" },
  borderline: { label: "Borderline — range crosses target", cls: "border-amber-700 text-amber-900" },
  above: { label: "Above target", cls: "border-red-800 text-red-800" },
};

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function ExportPrintView(props: PrintPlanProps) {
  const {
    room,
    occupancy,
    noiseScenario,
    budget,
    rt60,
    u50,
    panels,
    seating,
    generatedAt,
    shareUrl,
    targetRt60 = 0.6,
    disclaimer = DEFAULT_DISCLAIMER,
  } = props;

  const currency = budget.currency ?? "USD";
  const volume = room.lengthM * room.widthM * room.heightM;
  const totalArea = panels.reduce((s, p) => s + p.areaM2, 0);
  const totalCost = panels.reduce((s, p) => s + p.cost, 0);
  const budgetPct = budget.limit > 0 ? Math.min(100, (budget.used / budget.limit) * 100) : 0;
  const before = VERDICT_STYLE[rtVerdict(rt60.before, targetRt60)];
  const after = VERDICT_STYLE[rtVerdict(rt60.after, targetRt60)];
  const specialSeats = seating.filter((s) => s.tags.length > 0);

  return (
    <>
      {/* Page setup for print. Kept minimal so it never fights the host app's CSS. */}
      <style>{`
        @media print {
          @page { size: auto; margin: 12mm; }
          html, body { background: #fff !important; }
          .rt-print-root { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .rt-avoid-break { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      <div className="rt-print-root bg-slate-100 py-6 print:bg-white print:py-0">
        {/* Screen-only toolbar */}
        <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-2 print:hidden">
          <p className="text-sm text-slate-600">Preview of your one-page plan.</p>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2"
          >
            Print / Save as PDF
          </button>
        </div>

        <article
          aria-label={`Classroom improvement plan for ${room.name}`}
          className="mx-auto max-w-[210mm] bg-white p-8 text-[12px] leading-snug text-slate-900 shadow-sm ring-1 ring-slate-300 print:max-w-none print:p-0 print:text-[10.5px] print:shadow-none print:ring-0"
        >
          {/* Header */}
          <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-sky-800">
                RoomTune · Classroom improvement plan
              </p>
              <h1 className="mt-0.5 text-xl font-bold print:text-lg">{room.name}</h1>
              <p className="mt-0.5 text-slate-700">
                {room.lengthM.toFixed(1)} × {room.widthM.toFixed(1)} × {room.heightM.toFixed(1)} m ·{" "}
                {volume.toFixed(0)} m³
              </p>
            </div>
            <dl className="grid shrink-0 grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-right">
              <dt className="text-slate-500">Generated</dt>
              <dd className="font-medium">{fmtDate(generatedAt)}</dd>
              <dt className="text-slate-500">Occupancy</dt>
              <dd className="font-medium">{OCCUPANCY_LABEL[occupancy]}</dd>
              <dt className="text-slate-500">Noise</dt>
              <dd className="font-medium">{NOISE_LABEL[noiseScenario]}</dd>
            </dl>
          </header>

          {/* Results summary */}
          <section aria-labelledby="pp-results" className="rt-avoid-break mt-4">
            <h2 id="pp-results" className="text-sm font-semibold uppercase tracking-wide text-slate-700">
              Predicted results <span className="font-normal normal-case text-slate-500">(central estimate, with range)</span>
            </h2>
            <table className="mt-1.5 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-400 text-slate-600">
                  <th scope="col" className="py-1 pr-2 font-semibold">Metric</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Before</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">After plan</th>
                  <th scope="col" className="py-1 font-semibold">Target</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-200 align-top">
                  <th scope="row" className="py-1.5 pr-2 font-medium">RT60 (reverberation)</th>
                  <td className="py-1.5 pr-2">
                    <span className="font-mono">{fmtRange(rt60.before, 2, "s")}</span>
                    <span className={`ml-1 inline-block rounded border px-1 text-[10px] font-semibold ${before.cls}`}>
                      {before.label}
                    </span>
                  </td>
                  <td className="py-1.5 pr-2">
                    <span className="font-mono font-semibold">{fmtRange(rt60.after, 2, "s")}</span>
                    <span className={`ml-1 inline-block rounded border px-1 text-[10px] font-semibold ${after.cls}`}>
                      {after.label}
                    </span>
                  </td>
                  <td className="py-1.5 font-mono">≤ {targetRt60.toFixed(1)} s</td>
                </tr>
                <tr className="align-top">
                  <th scope="row" className="py-1.5 pr-2 font-medium">U50 (speech clarity, room avg.)</th>
                  <td className="py-1.5 pr-2 font-mono">{fmtRange(u50.before, 1, "dB")}</td>
                  <td className="py-1.5 pr-2 font-mono font-semibold">{fmtRange(u50.after, 1, "dB")}</td>
                  <td className="py-1.5 text-slate-600">Higher is better</td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Budget */}
          <section aria-labelledby="pp-budget" className="rt-avoid-break mt-4">
            <div className="flex items-baseline justify-between">
              <h2 id="pp-budget" className="text-sm font-semibold uppercase tracking-wide text-slate-700">
                Budget
              </h2>
              <p>
                <span className="font-mono font-semibold">{money(budget.used, currency)}</span>
                <span className="text-slate-600"> used of {money(budget.limit, currency)}</span>
              </p>
            </div>
            <div
              className="mt-1 h-2 w-full rounded bg-slate-200"
              role="img"
              aria-label={`${budgetPct.toFixed(0)}% of budget used`}
            >
              <div className="h-2 rounded bg-sky-800" style={{ width: `${budgetPct}%` }} />
            </div>
          </section>

          {/* Panels */}
          <section aria-labelledby="pp-panels" className="rt-avoid-break mt-4">
            <h2 id="pp-panels" className="text-sm font-semibold uppercase tracking-wide text-slate-700">
              Recommended panels ({panels.length} zones)
            </h2>
            <table className="mt-1.5 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-400 text-slate-600">
                  <th scope="col" className="py-1 pr-2 font-semibold">Zone</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Surface</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Material</th>
                  <th scope="col" className="py-1 pr-2 text-right font-semibold">Area</th>
                  <th scope="col" className="py-1 text-right font-semibold">Cost</th>
                </tr>
              </thead>
              <tbody>
                {panels.map((p) => (
                  <tr key={p.zoneId} className="border-b border-slate-200">
                    <td className="py-1 pr-2 font-mono font-semibold">{p.zoneId}</td>
                    <td className="py-1 pr-2">{SURFACE_LABEL[p.surface]}</td>
                    <td className="py-1 pr-2">{p.material}</td>
                    <td className="py-1 pr-2 text-right font-mono">{p.areaM2.toFixed(1)} m²</td>
                    <td className="py-1 text-right font-mono">{money(p.cost, currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-400 font-semibold">
                  <td className="py-1 pr-2" colSpan={3}>Total</td>
                  <td className="py-1 pr-2 text-right font-mono">{totalArea.toFixed(1)} m²</td>
                  <td className="py-1 text-right font-mono">{money(totalCost, currency)}</td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* Seating */}
          <section aria-labelledby="pp-seating" className="rt-avoid-break mt-4">
            <h2 id="pp-seating" className="text-sm font-semibold uppercase tracking-wide text-slate-700">
              Seating summary{" "}
              <span className="font-normal normal-case text-slate-500">
                ({specialSeats.length} seat{specialSeats.length === 1 ? "" : "s"} with access needs)
              </span>
            </h2>
            <table className="mt-1.5 w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-400 text-slate-600">
                  <th scope="col" className="py-1 pr-2 font-semibold">Seat</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Position</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">Needs</th>
                  <th scope="col" className="py-1 pr-2 font-semibold">U50 after</th>
                  <th scope="col" className="py-1 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody>
                {seating.map((s) => (
                  <tr key={s.seatId} className="border-b border-slate-200 align-top">
                    <td className="py-1 pr-2 font-mono font-semibold">{s.seatId}</td>
                    <td className="py-1 pr-2">{s.position}</td>
                    <td className="py-1 pr-2">
                      {s.tags.length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span className="flex flex-wrap gap-1">
                          {s.tags.map((t) => (
                            <span
                              key={t}
                              title={TAG_LABEL[t]}
                              className="rounded border border-slate-500 px-1 font-mono text-[10px] font-semibold"
                            >
                              {t}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="py-1 pr-2 font-mono">{s.u50AfterDb ? fmtRange(s.u50AfterDb, 1, "dB") : "—"}</td>
                    <td className="py-1 text-slate-700">{s.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[10px] text-slate-500">
              Tags: L-ear = better left ear · R-ear = better right ear · wheelchair = step-free seat on clear aisle.
            </p>
          </section>

          {/* Footer */}
          <footer className="rt-avoid-break mt-5 border-t-2 border-slate-900 pt-2">
            <p className="font-semibold">{disclaimer}</p>
            <p className="mt-1 text-[10px] text-slate-600">
              Ranges show model uncertainty (materials, occupancy, and formula choice). Seating notes are practical
              suggestions, not clinical advice. For compliance or building works, have the room measured by a
              qualified acoustician.
              {shareUrl ? (
                <>
                  {" "}Reopen this plan: <span className="break-all font-mono">{shareUrl}</span>
                </>
              ) : null}
            </p>
          </footer>
        </article>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Placeholder data — for local testing ONLY. Not real measurements.   */
/* ------------------------------------------------------------------ */

export const EXAMPLE_PRINT_PLAN: PrintPlanProps = {
  room: { name: "Room 204 (example)", lengthM: 9.0, widthM: 6.5, heightM: 3.2 },
  occupancy: "winterCoats",
  noiseScenario: "openWindow52",
  budget: { used: 1180, limit: 1500, currency: "USD" },
  rt60: {
    before: { low: 1.35, mid: 1.6, high: 1.9 },
    after: { low: 0.48, mid: 0.56, high: 0.66 },
  },
  u50: {
    before: { low: -6.5, mid: -4.0, high: -1.5 },
    after: { low: 0.5, mid: 2.5, high: 4.0 },
  },
  panels: [
    { zoneId: "C-02", surface: "ceiling", material: "40 mm mineral-fibre tile", areaM2: 9.6, cost: 230 },
    { zoneId: "C-05", surface: "ceiling", material: "40 mm mineral-fibre tile", areaM2: 9.6, cost: 230 },
    { zoneId: "BW-01", surface: "backWall", material: "50 mm fabric-wrapped panel", areaM2: 4.8, cost: 260 },
    { zoneId: "LW-03", surface: "leftWall", material: "25 mm PET felt panel", areaM2: 3.6, cost: 150 },
    { zoneId: "RW-02", surface: "rightWall", material: "25 mm PET felt panel", areaM2: 3.6, cost: 150 },
    { zoneId: "RW-04", surface: "rightWall", material: "Pinboard (cork, 10 mm)", areaM2: 2.4, cost: 160 },
  ],
  seating: [
    { seatId: "A2", position: "Front row, left of centre", tags: ["R-ear"], u50AfterDb: { low: 3.0, mid: 4.5, high: 5.5 }, note: "Better ear faces teacher" },
    { seatId: "A5", position: "Front row, right of centre", tags: ["L-ear"], u50AfterDb: { low: 2.8, mid: 4.2, high: 5.3 }, note: "Away from street window" },
    { seatId: "B1", position: "Row 2, door-side aisle", tags: ["wheelchair"], u50AfterDb: { low: 1.5, mid: 3.0, high: 4.2 }, note: "Clear 0.9 m aisle to door" },
    { seatId: "D6", position: "Back row, window side", tags: [], u50AfterDb: { low: -0.5, mid: 1.0, high: 2.5 }, note: "Lowest score; keep window shut when possible" },
  ],
  generatedAt: "2027-01-10",
  shareUrl: "https://roomtune.example/#cfg=EXAMPLE",
  targetRt60: 0.6,
};
