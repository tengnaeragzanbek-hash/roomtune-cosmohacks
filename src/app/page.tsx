"use client";
import dynamic from "next/dynamic";
import { useEffect, useState, useRef, useMemo } from "react";
import {
  ArrowUpRight,
  Share2,
  CircleHelp,
  RotateCcw,
  Box,
  Map,
  Maximize,
  Minimize,
  Plus,
  Minus,
  Scan,
  Mouse,
  Layers,
  Activity,
  Radio,
  Users,
  X,
  Info,
  TriangleAlert,
} from "lucide-react";
import Controls from "../components/Controls";
import Blueprint from "../components/Blueprint";
import Insights from "../components/Insights";
import LayoutEditor from "../components/LayoutEditor";
import { isBox, area } from "../components/layoutModel";
import {
  build,
  presets,
  interval,
  label,
  type Result,
  type Config,
  type SceneProps,
} from "../components/classroom";
import { geometry } from "../engine/geometry";
import { defaultAssignment } from "../engine/seating";
import type { preview } from "../engine/preview";
import type { Progress } from "../engine/optimizer";
import { runOptimization } from "../workers/client";
import { treatments } from "../data/materials";
import { PlanTools, Sheet } from "../components/PlanTools";
import { makePlan } from "../engine/exportPlan";
import { decodeConfig } from "../engine/share";
import {Wordmark,RoomTitle,SoundField} from "../components/Identity";
import "./studio.css";

const Room = dynamic(() => import("../components/Room3D"), {
  ssr: false,
  loading: () => <div className="loading">Preparing 3D room…</div>,
});
export default function Home() {
  const [page,navigate]=useState(0);
  function go(index:number){
    setFull(false);
    navigate(index);
    window.scrollTo(0,0);
  }
  const [exporting, openExport] = useState(false);
  const [completed, complete] = useState<number[]>([]);
  const [linkNote, note] = useState("");
  const linkGeneration = useRef(0);
  const [editing, edit] = useState(false);
  const [preset, setPreset] = useState(0),
    [c, set] = useState(presets[0]);
  const [flat, setFlat] = useState(false),
    [zoom, setZoom] = useState(1),
    [reset, setReset] = useState(0),
    [full, setFull] = useState(false);
  const [layer, setLayer] = useState("Classroom"),
    [after, setAfter] = useState(false),
    [selected, select] = useState<number | null>(null);
  const [base, setBase] = useState<ReturnType<typeof preview>>(),
    [result, setResult] = useState<Result>(),
    [progress, setProgress] = useState<Progress>();
  const [error, setError] = useState(""),
    [noGL, setNoGL] = useState(false);
  const help = useRef<HTMLDialogElement>(null),
    cancel = useRef<() => void>(() => {});
  const input = useMemo(() => build(c), [c]),
    g = useMemo(() => geometry(input.room), [input]);
  const custom = !isBox(c.layout, c.size);
  const insufficient =
    input.students.filter((s) => s.wheelchair).length > input.seats.filter((s) => s.aisle).length;
  function center() {
    setZoom(1);
    setReset((n) => n + 1);
  }
  const report = useMemo(
    () => (insufficient || progress ? undefined : makePlan(c, result, completed)),
    [c, result, insufficient, progress, completed],
  );
  function update(patch: Partial<Config>, fromLink = false) {
    complete([]);
    linkGeneration.current++;
    if (!fromLink) {
      if (location.hash.startsWith("#cfg="))
        history.replaceState(history.state, "", location.pathname + location.search);
      note("");
    }
    cancel.current();
    setProgress(undefined);
    setResult(undefined);
    setBase(undefined);
    setAfter(false);
    setError("");
    select(null);
    setLayer("Classroom");
    set((old) => ({ ...old, ...patch }));
  }
  function choose(i: number) {
    setPreset(i);
    update({ ...presets[i], layout: undefined });
    center();
  }
  useEffect(() => {
    function load() {
      const token = ++linkGeneration.current;
      if (!location.hash.startsWith("#cfg=")) return;
      decodeConfig(location.hash)
        .then((config) => {
          if (token !== linkGeneration.current) return;
          edit(false);
          openExport(false);
          setPreset(presets.findIndex((p) => p.name === config.name));
          update({ ...config, layout: config.layout }, true);
          center();
          note("Shared room loaded. Settings restored.");
        })
        .catch(() => {
          if (token === linkGeneration.current)
            note("Invalid room link. Your current room is unchanged.");
        });
    }
    load();
    window.addEventListener("hashchange", load);
    return () => {
      linkGeneration.current++;
      window.removeEventListener("hashchange", load);
    };
  }, []);
  useEffect(() => {
    if (custom) return;
    let stop = () => {};
    const timer = setTimeout(() => {
      stop = runOptimization({ id: "preview", input, previewOnly: true }, (m) => {
        if (m.type === "preview") setBase(m.result);
        if (m.type === "error") setError(m.message);
      });
    }, 150);
    return () => {
      clearTimeout(timer);
      stop();
      cancel.current();
    };
  }, [input, custom]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  function run() {
    if (custom) return;
    cancel.current();
    if (progress) {
      setProgress(undefined);
      setLayer("Classroom");
      return;
    }
    setError("");
    complete([]);
    setProgress({ stage: "paths", percent: 0 });
    setResult(undefined);
    setAfter(false);
    cancel.current = runOptimization({ id: "plan", input }, (m) => {
      if (m.type === "progress") {
        if (m.progress.sensitivity) setLayer("Sensitivity");
        setProgress((prev) => ({ ...prev, ...m.progress }));
      } else {
        setProgress(undefined);
        if (m.type === "error") setError(m.message);
        if (m.type === "result") {
          setResult(m.result);
          setLayer("Materials");
          setAfter(true);
        }
      }
    });
  }
  const current = result ? result.benchmarks[after ? 4 : 0] : base;
  const props: SceneProps = {
    input,
    g,
    config: c,
    layer,
    after,
    result,
    zoom,
    reset,
    selected,
    select,
    assignment:
      current?.assignment ??
      (custom && !insufficient ? defaultAssignment(input.students, input.seats) : []),
    scores: current?.seatU50.map((s) => s.mean) ?? [],
    sensitivity: progress?.sensitivity ?? result?.sensitivity,
    fallback: () => {
      setNoGL(true);
      setFlat(true);
    },
  };
  const owner = selected === null ? -1 : props.assignment.indexOf(selected);
  const metrics = [
    {
      name: "Reverberation",
      short: "RT60",
      data: current?.midRT,
      digits: 2,
      unit: "s",
      Icon: Activity,
    },
    {
      name: input.mode === "group" && result ? "Discussion speech" : "Useful speech",
      short: input.mode === "group" && !result ? "Teacher U50" : "Mean U50",
      data: current?.meanU50,
      digits: 1,
      unit: "dB",
      Icon: Radio,
    },
    {
      name: "Lowest 20% of seats",
      short: "U50",
      data: current?.worstU50,
      digits: 1,
      unit: "dB",
      Icon: Users,
    },
  ];
  return (
    <>
      <header className="top">
        <Wordmark/>
        <nav className="mainNav" aria-label="Workspace">
          <i style={{transform:"translateX("+page*100+"%)"}}/>
          {["Studio","Analysis","Plan"].map((name,i)=><button key={name} aria-current={page===i?"page":undefined} onClick={()=>go(i)}>
           <small>0{i+1}</small><span>{name}</span>
          </button>)}
        </nav>
        <button className="ml-auto utility" aria-label="Quick guide" onClick={() => help.current?.showModal()}>
          <CircleHelp />
          <span>Guide</span>
        </button>
        <button className="outlineBtn utility" aria-label="Reset" onClick={() => choose(preset)}>
          <RotateCcw />
          <span>Reset</span>
        </button>
        <button
          className="exportBtn"
          aria-label="Share and export"
          onClick={() => openExport(true)}
        >
          <Share2 />
          <span>Share &amp; export</span>
        </button>
      </header>
      {exporting && (
        <PlanTools
          toggle={(i) =>
            complete((list) => (list.includes(i) ? list.filter((n) => n !== i) : [...list, i]))
          }
          config={c}
          report={report}
          close={() => openExport(false)}
        />
      )}
      <div className="printOnly">
        {report ? (
          <Sheet report={report} />
        ) : (
          <p>Resolve seating constraints or wait for optimization before printing.</p>
        )}
      </div>
      <main data-page={page}>
        {editing && (
          <LayoutEditor
            config={c}
            close={() => edit(false)}
            apply={(layout) => {
              update({ layout, count: Math.min(c.count, layout?.seats.length ?? c.rows * c.cols) });
              edit(false);
              center();
            }}
          />
        )}
        <Controls
          edit={() => edit(true)}
          c={c}
          update={update}
          preset={preset}
          choose={choose}
          run={run}
          progress={progress}
        />
        <article key={page} className="workspace">
          {linkNote && (
            <div role="status" className="linkNote">
              {linkNote}
              <button aria-label="Dismiss message" onClick={() => note("")}>
                <X />
              </button>
            </div>
          )}
          {page===0?<><div className={(full ? "viewer expanded" : "viewer")+(flat?" flat":"")} onPointerMove={e=>{
            if(e.pointerType!=="mouse"||e.buttons)return;
            const r=e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty("--dx",((e.clientX-r.left)/r.width-.5)*14+"px");
            e.currentTarget.style.setProperty("--dy",((e.clientY-r.top)/r.height-.5)*10+"px");
          }}>
            <SoundField mode={c.mode}/>
            <RoomTitle config={c} preset={preset}/>
            <div className="toolbar">
              <div className="segment">
                <button aria-pressed={!flat} disabled={noGL} onClick={() => setFlat(false)}>
                  <Box />
                  3D view
                </button>
                <button aria-pressed={flat} onClick={() => setFlat(true)}>
                  <Map />
                  2D plan
                </button>
              </div>
              <label className="layers">
                <Layers />
                <select
                  aria-label="View layer"
                  value={layer}
                  onChange={(e) => {
                    setLayer(e.target.value);
                    if (e.target.value === "Materials") setAfter(true);
                  }}
                >
                  <option>Classroom</option>
                  <option disabled={custom}>Seat map</option>
                  <option disabled={!result}>Materials</option>
                  <option disabled={!props.sensitivity}>Sensitivity</option>
                </select>
              </label>
              <button className="tool" aria-label="Expand view" onClick={() => setFull(!full)}>
                {full ? <Minimize /> : <Maximize />}
              </button>
            </div>
            <div className="stage"><div className="modelFrame" key={String(flat)}>{flat ? <Blueprint {...props} /> : <Room {...props} />}</div></div>
            {!flat && (
              <div className="zoom">
                {[
                  [Plus, "Zoom in", 1.15],
                  [Minus, "Zoom out", 0.87],
                  [Scan, "Reset camera", 0],
                ].map(([I, title, f]) => {
                  const Icon = I as typeof Plus;
                  return (
                    <button
                      key={String(title)}
                      aria-label={String(title)}
                      onClick={() =>
                        f ? setZoom((z) => Math.min(2, Math.max(0.55, z * Number(f)))) : center()
                      }
                    >
                      <Icon />
                    </button>
                  );
                })}
              </div>
            )}
            {result && (
              <div className="compare segment">
                {["Before", "After"].map((s, i) => (
                  <button key={s} aria-pressed={after === !!i} onClick={() => setAfter(!!i)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {selected !== null && (
              <div className="popover">
                <button
                  className="float-right"
                  aria-label="Close seat"
                  onClick={() => select(null)}
                >
                  <X />
                </button>
                <b>Seat {c.layout ? selected + 1 : label(selected, c.cols)}</b> ·{" "}
                {owner >= 0 ? "Student " + (owner + 1) : "Empty"}{" "}
                {input.seats[selected].aisle ? " · Aisle" : ""}
                {!custom && (
                  <p>
                    Teacher U50 {current ? interval(current.seatU50[selected].range) + " dB" : "…"}
                    <button
                      className="mt-2 underline"
                      onClick={() => go(1)}
                    >
                      Listen &amp; inspect seat
                    </button>
                  </p>
                )}
              </div>
            )}
            <div className="legend">
              {layer === "Seat map" || layer === "Sensitivity" ? (
                <>
                  {layer === "Seat map" ? "Teacher U50 · ≤ −10 dB" : "Gain per $ · Low"}
                  <span className="scale" />
                  {layer === "Seat map" ? "≥ 2 dB" : "High"}
                </>
              ) : (
                <>
                  {layer === "Materials" && after && (
                    <>
                      <i style={{ background: "#059b87" }} />
                      Treatment
                    </>
                  )}
                  {!!input.scenario.sources?.length && (
                    <>
                      <i />
                      Noise source
                    </>
                  )}{" "}
                  <span className="hint">
                    <Mouse />
                    {flat ? "Select a desk" : "Drag to orbit · Scroll to zoom"}
                  </span>
                </>
              )}
            </div>
          </div>
          {custom && insufficient && (
            <p role="alert">Mark enough aisle seats in Edit layout to assign all students.</p>
          )}
          {noGL && <p>WebGL is unavailable. The interactive 2D plan is active.</p>}
          {custom && c.layout ? (
            <div className="notice">
              <b>
                Custom floor plan · {area(c.layout.outline).toFixed(1)} m² · {input.seats.length}{" "}
                seats
              </b>
              <br />
              Layout only. Acoustic estimates, wall fixtures and optimization require a rectangular
              room. Choose Edit layout → Walls → Rectangle to enable them.
            </div>
          ) : (
            <>
              <div className="summary">
                <h2>{after ? "Optimized room" : "Current room"}</h2>
                <span className="status" role="status">
                  {progress
                    ? progress.stage + " · " + progress.percent + "%"
                    : current
                      ? "Screening estimates"
                      : "Calculating…"}
                </span>
                <button className="analysisLink" onClick={()=>go(1)}>View analysis <ArrowUpRight/></button>
              </div>
              <div className="metrics">
                {metrics.map(({ name, short, data, digits, unit, Icon }) => (
                  <div key={name}>
                    <h3>
                      <Icon />
                      {name}
                    </h3>
                    <strong>
                      {data ? interval(data.range, digits) : "—"} <small>{unit}</small>
                    </strong>
                    <span>{short}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          </>:<>
            <div className="pageTitle">
              <div className="eyebrow">0{page+1} / {c.name}</div>
              <h1>{page===1?"Analysis":"Room plan"}</h1>
              <SoundField mode={c.mode}/>
            </div>
          {page===1&&!custom && (
            <Insights
              input={input}
              index={selected ?? Math.floor(input.seats.length / 2)}
              select={select}
              result={result}
              config={c}
              after={after}
              setAfter={setAfter}
            />
          )}
          {page===1&&custom&&<p className="notice">Use a rectangular floor plan to run acoustic analysis.</p>}
          {page===2&&(report?<Sheet report={report} toggle={i=>complete(list=>list.includes(i)?list.filter(n=>n!==i):[...list,i])}/>:<p className="notice">Finish optimization or resolve the aisle shortage to prepare your plan.</p>)}
          </>}
          {error && <p role="alert">{error}</p>}
          {page===0&&result && (
            <details open>
              <summary>
                Material plan · ${result.cost.toFixed(2)} of ${c.budget}
              </summary>
              {Object.keys(result.plan).length === 0 && <p>No additional treatment selected.</p>}
              {Object.entries(result.plan).map(([id, t]) => (
                <p key={id}>
                  Zone {id} · {g.zones[+id].face} · {treatments[t].name} ·{" "}
                  {g.zones[+id].area.toFixed(2)} m²
                </p>
              ))}
              {result.truncated && (
                <p>Some distant seats have a shortened early reflection window.</p>
              )}
            </details>
          )}
          {page===0&&c.ceiling === "treated" && base && (
            <div className="notice">
              Original room comparison · Eyring {interval(base.eyring.range, 2)} s vs. Arau-Puchades{" "}
              {interval(base.midRT.range, 2)} s. The whole-room average can hide sidewall
              reflections. The treated ceiling uses an effective coefficient.
            </div>
          )}
          {page!==2&&base && (
            <p className="warning">
              <TriangleAlert />
              Geometric estimates are approximate below {interval(base.limit.range, 0)} Hz in the
              original room. Optimization uses 500–4000 Hz.
            </p>
          )}
          {page!==2&&<p className="disclaimer">
            Screening &amp; planning tool only — uncalibrated geometric acoustics model with
            explicit uncertainty bands; not a substitute for ISO 3382 measurement or audiological
            assessment.
          </p>}
        </article>
      </main>
      <dialog ref={help}>
        <header>
          <h2>
            <Info />
            Quick guide
          </h2>
          <button aria-label="Close guide" onClick={() => help.current?.close()}>
            <X />
          </button>
        </header>
        <h3>1. Set up the classroom</h3>
        <p>
          Pick a preset and adjust its dimensions. Advanced settings include wall materials, noise
          sources, desk rows, prices and student preferences.
        </p>
        <h3>2. Explore the room</h3>
        <p>
          Select a desk to see the estimated teacher signal. L and R indicate ear preferences, F
          means front preferred and ♿ marks a wheelchair assignment. Red markers indicate local
          noise. The wave marks street traffic, the fan marks HVAC and D marks the hallway door.
          Rotate to see treatments on cutaway walls. Use the 2D plan for keyboard selection.
        </p>
        <h3>3. Optimize and compare</h3>
        <p>
          Compare Before and After. The sensitivity layer shows the training score gain per dollar
          for one treatment at a time. The seat map shows average teacher U50. Higher U50 means more
          useful speech relative to noise and late reflections. Shorter RT60 means quicker decay.
          Target {c.target} s.
        </p>
        <p>
          Preview ranges use six simulated cases. Optimized comparisons use 26 separate cases
          varying absorption, attendance, teacher and noise. Discussion previews use teacher speech.
          After optimization, both discussion results combine teacher and approximate peer speech in
          groups of four. These ranges are scenario spreads, not confidence intervals.
        </p>
      </dialog>
    </>
  );
}
