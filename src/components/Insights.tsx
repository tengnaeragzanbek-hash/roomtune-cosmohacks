import { useEffect, useState } from "react";
import { Headphones, ChartNoAxesColumn, Activity, SlidersHorizontal, BookOpen } from "lucide-react";
import Method from "./Method";
import { interval, label, type Result, type Config } from "./classroom";
import type { Request } from "../engine/optimizer";
import { stiLabel } from "../engine/acoustics";
import type { analyze } from "../engine/analysis";
import Listener from "./Listener";
import "./insights.css";

type Analysis = ReturnType<typeof analyze>;
type Range = readonly [number, number];
type Row = { label: string; range: Range; point?: number; ci?: Range };
function RangeChart({
  rows,
  unit,
  digits = 1,
  target,
}: {
  rows: Row[];
  unit: string;
  digits?: number;
  target?: number;
}) {
  const limit = Math.max(0.01, ...rows.flatMap((r) => r.range.map(Math.abs)), target ?? 0);
  const min = rows.some((r) => r.range[0] < 0) ? -limit : 0;
  const max = rows.every((r) => r.range[1] <= 0) && min < 0 ? 0 : limit;
  const pct = (v: number) => (100 * (v - min)) / (max - min) + "%";
  return (
    <div className="rangeChart">
      {rows.map(({ label, range: [lo, hi], point, ci }) => (
        <div key={label} className="rangeRow">
          <span>{label}</span>
          <div className="track" aria-hidden="true">
            <i className="zeroLine" style={{ left: pct(0) }} />
            <div
              className="spread"
              style={{ left: pct(lo), width: ((hi - lo) * 100) / (max - min) + "%" }}
            />
            {target !== undefined && <i className="targetLine" style={{ left: pct(target) }} />}
            {ci && (
              <div
                className="ci"
                style={{ left: pct(ci[0]), width: ((ci[1] - ci[0]) * 100) / (max - min) + "%" }}
              />
            )}
            {point !== undefined && <i className="meanDot" style={{ left: pct(point) }} />}
          </div>
          <b>
            {interval([lo, hi], digits)} {unit}
          </b>
        </div>
      ))}
      <div className="rangeRow axis">
        <span />
        <div>
          <span>{min.toFixed(digits)}</span>
          <span>
            {max.toFixed(digits)} {unit}
          </span>
        </div>
      </div>
    </div>
  );
}

function Benchmarks({ result }: { result: Result }) {
  const names: Record<string, string> = {
    original: "Original",
    random: "Random × 50",
    uniform: "Uniform",
    back: "Back wall first",
    ceiling: "Ceiling center",
    roomtune: "RoomTune",
  };
  const random = result.randomBaseline;
  const all = [result.benchmarks[0], random, ...result.benchmarks.slice(1)];
  const best = all.reduce((a, b) => (a.score.mean >= b.score.mean ? a : b));
  const win = all
    .filter((b) => Math.abs(best.score.mean - b.score.mean) < 1e-7)
    .map((b) => names[b.name]);
  return (
    <>
      <h3>Held-out score · higher is better</h3>
      <p>
        All plans use the same budget cap. The dot shows the mean and the bar spans the observed
        scores across {result.testCount} unseen scenarios. The orange line is the random mean’s 95%
        confidence interval across seeds.
      </p>
      <RangeChart
        unit="pt"
        digits={2}
        rows={all.map((r) => ({
          label: names[r.name],
          range: r.score.range,
          point: r.score.mean,
          ci: r.name === "random" ? random.scoreCI95 : undefined,
        }))}
      />
      <p>
        <b>Highest mean score · {win.join(" / ")}</b> · Random 95% CI{" "}
        {interval(random.scoreCI95, 2)} pt. Random bars include all seed and scenario combinations.
      </p>
      <div className="dataTable">
        <table>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Spend (USD)</th>
              <th>Δ vs original (pt)</th>
              <th>Lowest 20% U50 (dB)</th>
            </tr>
          </thead>
          <tbody>
            {all.map((b) => (
              <tr key={b.name}>
                <th>{names[b.name]}</th>
                <td>
                  {typeof b.cost === "number" ? b.cost.toFixed(2) : interval(b.cost.range, 2)}
                </td>
                <td>{interval(b.delta.range, 2)}</td>
                <td>{interval(b.worstU50.range)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Score combines lowest-fifth and mean seat utility, preference bonuses, excess decay and
        installation penalties. Baselines retain the initial accessible seating. RoomTune also
        reassigns seats. Paired changes compare each run with its original scenario.
      </p>
    </>
  );
}

function Metrics({ data, target }: { data: Analysis[number]; target: number }) {
  const [key, pick] = useState<"ap" | "c50" | "u50" | "drr" | "sti">("ap");
  return (
    <>
      <div className="insighthead">
        <h3>Octave bands</h3>
        <select
          aria-label="Chart metric"
          value={key}
          onChange={(e) => pick(e.target.value as typeof key)}
        >
          <option value="ap">RT60 · Arau-Puchades</option>
          <option value="u50">U50 · Useful speech</option>
          <option value="c50">C50 · Clarity</option>
          <option value="drr">DRR · Direct sound</option>
          <option value="sti">MTF proxy</option>
        </select>
      </div>
      <RangeChart
        rows={data.bands.map((b) => ({ label: b.hz + " Hz", range: b[key] }))}
        target={key === "ap" ? target : undefined}
        digits={key === "ap" || key === "sti" ? 2 : 1}
        unit={key === "ap" ? "s" : key === "sti" ? "" : "dB"}
      />
      {key === "ap" && (
        <p>
          Orange marker · {target} s planning target. The optimizer uses the average of 500 and 1000
          Hz. This is not a compliance test.
        </p>
      )}
      <div className="dataTable">
        <table>
          <caption>Room decay estimates · seconds</caption>
          <thead>
            <tr>
              <th>Hz</th>
              <th>Sabine</th>
              <th>Eyring</th>
              <th>Arau-Puchades</th>
              <th>Fitzroy</th>
            </tr>
          </thead>
          <tbody>
            {data.bands.map((b) => (
              <tr key={b.hz}>
                <th>{b.hz}</th>
                {[b.sabine, b.eyring, b.ap, b.fitzroy].map((r, i) => (
                  <td key={i}>{interval(r, 2)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Selected seat · C50 {interval(data.c50)} dB · DRR {interval(data.drr)} dB · U50{" "}
        {interval(data.u50)} dB
      </p>
      <p>
        {stiLabel} · {interval(data.sti, 2)}. Four-band proxy with 14 modulation frequencies.
      </p>
    </>
  );
}

export default function Insights({
  input,
  index,
  select,
  result,
  config,
  after,
  setAfter,
}: {
  input: Request;
  index: number;
  select: (i: number) => void;
  result?: Result;
  config: Config;
  after: boolean;
  setAfter: (after: boolean) => void;
}) {
  const [tab, show] = useState("Listen");
  const [rows, setRows] = useState<Analysis>(),
    [error, setError] = useState("");
  const plan = result?.plan;
  useEffect(() => {
    if (tab === "Listen" || tab === "Benchmarks" || tab === "Methodology") return;
    setRows(undefined);
    setError("");
    const worker = new Worker(new URL("../workers/analysis.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: { data: { rows?: Analysis; error?: string } }) => {
      setRows(data.rows);
      setError(data.error ?? "");
      worker.terminate();
    };
    worker.onerror = () => {
      setError("Seat analysis unavailable.");
      worker.terminate();
    };
    worker.postMessage({ input, index, plan });
    return () => worker.terminate();
  }, [input, index, plan, tab]);
  const data = rows?.[after && plan ? 1 : 0];
  const tabs = [
    ["Listen", Headphones],
    ["Metrics", Activity],
    ["Benchmarks", ChartNoAxesColumn],
    ["Sensitivity", SlidersHorizontal],
    ["Methodology", BookOpen],
  ] as const;
  return (
    <div id="insights" className="insights">
      <nav aria-label="Room analysis">
        {tabs.map(([name, Icon]) => (
          <button key={name} aria-pressed={tab === name} onClick={() => show(name)}>
            <Icon />
            {name}
          </button>
        ))}
      </nav>
      <div className="panel">
        {tab !== "Benchmarks" && tab !== "Methodology" && (
          <div className="insighthead">
            <label>
              Listening position
              <select
                aria-label="Listening position"
                value={index}
                onChange={(e) => select(+e.target.value)}
              >
                {input.seats.map((s, i) => (
                  <option key={i} value={i}>
                    Seat {config.layout ? i + 1 : label(i, config.cols)}
                    {s.aisle ? " · Aisle" : ""}
                  </option>
                ))}
              </select>
            </label>
            {plan && tab !== "Listen" && (
              <div className="segment">
                {["Before", "After"].map((v, i) => (
                  <button key={v} aria-pressed={!!i === after} onClick={() => setAfter(!!i)}>
                    {v}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === "Methodology" ? (
          <Method size={config.size} />
        ) : tab === "Listen" ? (
          <Listener input={input} index={index} plan={plan} />
        ) : tab === "Benchmarks" ? (
          result ? (
            <Benchmarks result={result} />
          ) : (
            <p>Run Optimize room to compare six strategies on held-out scenarios.</p>
          )
        ) : error ? (
          <p role="alert">{error}</p>
        ) : !data ? (
          <p>Calculating seat estimates…</p>
        ) : (
          <>
            {tab === "Metrics" ? (
              <>
                <Metrics data={data} target={input.target ?? 0.6} />
                <p>
                  Ranges cover {plan ? "26 held-out" : "six preview"} scenarios. Seat values use the
                  teacher source even in discussion mode.
                </p>
              </>
            ) : (
              <>
                <h3>What changes this seat’s U50?</h3>
                <p>
                  One factor at a time, relative to the nominal teacher signal. Left of zero is
                  worse. Longer bars indicate more sensitivity.
                </p>
                <RangeChart rows={data.tornado} unit="dB" digits={2} />
                <p>
                  These are modeled changes with the same plan and seat, including the nominal case.
                  Attendance is rounded to whole students.
                </p>
              </>
            )}
            {data.truncated && (
              <p>
                Some simulated positions exceed the 80 ms reflection cutoff. Early energy may be
                underestimated.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
