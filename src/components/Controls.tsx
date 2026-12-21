import { useRef, useState } from "react";
import { isBox } from "./layoutModel";
import { PenTool } from "lucide-react";
import {
  School,
  SlidersHorizontal,
  Users,
  Volume2,
  Ruler,
  Presentation,
  UsersRound,
  Wallet,
  ArrowUpRight,
  X,
  ChevronDown,
  LoaderCircle,
} from "lucide-react";
import { surfaces, treatments, defaultPrices, type Treatment } from "../data/materials";
import { presets, type Config } from "./classroom";
import type { Progress } from "../engine/optimizer";

export function NumberField({
  title,
  value,
  min,
  max,
  onChange,
  step = 1,
}: {
  title: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  step?: number;
}) {
  const [draft, set] = useState<string>();
  return (
    <label>
      {title}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber;
          set(undefined);
          if (Number.isFinite(n))
            onChange(
              Math.max(min, Math.min(max, Math.round(Math.round(n / step) * step * 1000) / 1000)),
            );
        }}
      />
    </label>
  );
}
export default function Controls({
  edit: openEditor,
  c,
  update,
  preset,
  choose,
  run,
  progress,
}: {
  c: Config;
  edit: () => void;
  update: (v: Partial<Config>) => void;
  preset: number;
  choose: (n: number) => void;
  run: () => void;
  progress?: Progress;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const student = Math.min(index, Math.max(0, c.count - 1)),
    profile = c.profiles[student] ?? {};
  function edit(p: typeof profile) {
    const profiles = Array.from({ length: c.count }, (_, i) => c.profiles[i] ?? {});
    profiles[student] = { ...profile, ...p };
    update({ profiles });
  }
  function select(key: keyof Config, title: string, opts: Record<string, string>) {
    return (
      <label>
        {title}
        <select
          aria-label={title || "Background noise"}
          value={String(c[key])}
          onChange={(e) => update({ [key]: e.target.value })}
        >
          {Object.entries(opts).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const check = (key: keyof Config, text: string) => (
    <label className="check">
      <input
        type="checkbox"
        checked={Boolean(c[key])}
        onChange={(e) => update({ [key]: e.target.checked })}
      />
      {text}
    </label>
  );
  const materials = Object.fromEntries(
    Object.entries(surfaces)
      .filter(([k]) => !["board", "woodDoor", "single", "double"].includes(k))
      .map(([k, v]) => [k, v.name]),
  );
  return (
    <aside className="rail">
      <div className="settings">
        <h2>
          <SlidersHorizontal />
          Room setup
          <button className="editLayout" onClick={openEditor}>
            <PenTool />
            Edit layout
          </button>
        </h2>
        <section>
          <h3>
            <School />
            Classroom preset
          </h3>
          <select
            aria-label="Classroom preset"
            value={preset}
            onChange={(e) => choose(+e.target.value)}
          >
            {presets.map((v, i) => (
              <option value={i} key={i}>
                {v.name}
              </option>
            ))}
          </select>
        </section>
        <section>
          <h3>
            <Ruler />
            Dimensions <small>meters</small>
          </h3>
          {c.layout ? (
            <p className="text-xs text-slate-600">
              {c.size.join(" × ")} m · {c.layout.seats.length} seats. Restore grid in Edit layout to
              resize.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {["Length", "Width", "Height"].map((t, i) => (
                <NumberField
                  key={t}
                  title={t}
                  min={[6, 5, 2.5][i]}
                  max={[14, 10, 5][i]}
                  step={0.1}
                  value={c.size[i]}
                  onChange={(n) => {
                    const size: [number, number, number] = [...c.size];
                    size[i] = n;
                    update({ size });
                  }}
                />
              ))}
            </div>
          )}
        </section>
        <section>
          <h3>
            <Users />
            Occupancy
          </h3>
          <div className="grid grid-cols-[32%_1fr] gap-2">
            <NumberField
              title="Students"
              min={0}
              max={c.layout?.seats.length ?? c.rows * c.cols}
              value={c.count}
              onChange={(count) => update({ count })}
            />
            {select("clothing", "Clothing", { winter: "Winter coats", light: "Light clothing" })}
          </div>
        </section>
        <section>
          <h3>
            <Volume2 />
            Background noise
          </h3>
          {select("background", "", {
            quiet: "Quiet · 35 dBA",
            normal: "Normal · 42 dBA",
            openWindow: "Open window · 52 dBA",
            group: "Group activity · 58 dBA",
          })}
        </section>
        <section>
          <h3>
            <Presentation />
            Teaching mode
          </h3>
          <div className="segment">
            <button aria-pressed={c.mode === "lecture"} onClick={() => update({ mode: "lecture" })}>
              <Presentation />
              Lecture
            </button>
            <button aria-pressed={c.mode === "group"} onClick={() => update({ mode: "group" })}>
              <UsersRound />
              Discussion
            </button>
          </div>
        </section>
        <button className="advanced" onClick={() => dialog.current?.showModal()}>
          <SlidersHorizontal />
          Advanced settings
          <ChevronDown className="ml-auto" />
        </button>
      </div>
      <div className="budget">
        <h3>
          <Wallet />
          Treatment budget <strong>${c.budget}</strong>
        </h3>
        <input
          type="range"
          aria-label="Treatment budget"
          value={c.budget}
          min={0}
          max={1000}
          step={5}
          onChange={(e) => update({ budget: +e.target.value })}
        />
        <div className="flex justify-between text-xs text-slate-500">
          <span>$0</span>
          <span>$1,000</span>
        </div>
        <button className="primary" disabled={!isBox(c.layout, c.size)} onClick={run}>
          {progress ? (
            <>
              <LoaderCircle className="animate-spin" />
              Cancel · {progress.percent}%
            </>
          ) : (
            <>
              <span className="speedBars" aria-hidden="true"/>
              Optimize room <ArrowUpRight/>
            </>
          )}
        </button>
        {progress && <progress max={100} value={progress.percent} />}
      </div>
      <dialog ref={dialog}>
        <header>
          <h2>Advanced settings</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </header>
        <h3>Surfaces & openings</h3>
        <div className="form">
          {select("wall", "Walls", materials)}
          {select("floor", "Floor", materials)}
          {select("ceiling", "Ceiling", materials)}
          {select("window", "Left windows", {
            none: "None",
            single: "Single glazing",
            double: "Double glazing",
          })}
          <NumberField
            title="Window span (%)"
            min={20}
            max={98}
            value={c.windowSpan}
            onChange={(windowSpan) => update({ windowSpan })}
          />
          {select("door", "Door location", { none: "None", back: "Back", right: "Right" })}
          {select("board", "Front board", {
            none: "None",
            white: "Whiteboard",
            black: "Blackboard",
          })}
          {select("hvac", "HVAC", { none: "Off", left: "Front left", right: "Front right" })}
          {c.window !== "none" && check("street", "Street noise at window")}
          {c.door !== "none" && check("hall", "Hallway noise at door")}
          {check("facingBoard", "Teacher facing board")}
        </div>
        <h3>Desks & accessibility</h3>
        <div className="form">
          {!c.layout &&
            (["rows", "cols"] as const).map((k) => (
              <NumberField
                key={k}
                title={k === "rows" ? "Desk rows" : "Desk columns"}
                min={2}
                max={6}
                value={c[k]}
                onChange={(n) =>
                  update({
                    [k]: n,
                    count: Math.min(c.count, n * c[k === "rows" ? "cols" : "rows"]),
                  })
                }
              />
            ))}
          <label>
            Student profile
            <select disabled={!c.count} value={student} onChange={(e) => setIndex(+e.target.value)}>
              {Array.from({ length: c.count }, (_, i) => (
                <option key={i} value={i}>
                  Student {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Better ear
            <select
              disabled={!c.count}
              value={profile.betterEar ?? "both"}
              onChange={(e) => edit({ betterEar: e.target.value as "left" | "right" | "both" })}
            >
              <option value="both">No preference</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </label>
          {(["wheelchair", "preferFront"] as const).map((k) => (
            <label key={k} className="check">
              <input
                disabled={!c.count}
                type="checkbox"
                checked={!!profile[k]}
                onChange={(e) => edit({ [k]: e.target.checked })}
              />
              {k === "wheelchair" ? "Wheelchair aisle" : "Prefer front"}
            </label>
          ))}
          {check("earHeuristic", "Directional ear heuristic")}
          <label className="check">
            <input
              type="checkbox"
              checked={c.target === 0.4}
              onChange={(e) => update({ target: e.target.checked ? 0.4 : 0.6 })}
            />
            Hearing support target (0.4 s)
          </label>
        </div>
        <p>
          Ear preference is a simplified directional heuristic, not clinical audiometry. Outer
          columns start as aisles. Check aisle flags after moving seats and verify clearances on
          site. Reducing desk capacity also limits attendance.
        </p>
        <h3>Material costs · USD per m²</h3>
        <div className="form">
          {(Object.keys(treatments) as Treatment[])
            .filter((k) => k !== "none")
            .map((k) => (
              <NumberField
                key={k}
                title={treatments[k].name}
                value={c.prices[k] ?? defaultPrices[k]}
                min={0}
                max={500}
                step={0.01}
                onChange={(n) => update({ prices: { ...c.prices, [k]: n } })}
              />
            ))}
        </div>
        <button className="primary" onClick={() => dialog.current?.close()}>
          Done
        </button>
      </dialog>
    </aside>
  );
}

