import { useRef, useState, useEffect, type PointerEvent } from "react";
import { Undo2, RotateCw, Trash2, Check, X, Armchair, Plus, Move, PenTool } from "lucide-react";
import { editable, type Config } from "./classroom";
import {
  area,
  conflicts,
  dimensions,
  furnitureScale,
  isBox,
  rectangle,
  validOutline,
  type Layout,
  type Item,
  type Point,
} from "./layoutModel";

export default function LayoutEditor({
  config,
  close,
  apply,
}: {
  config: Config;
  close: () => void;
  apply: (layout: Layout | undefined) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const [x, y] = config.size,
    scale = furnitureScale(config.size, config.rows, config.cols);
  const [layout, set] = useState(() => editable(config)),
    [history, save] = useState<Layout[]>([]);
  const [tool, choose] = useState<"move" | "desk" | "chair" | "wall">("move");
  const [selected, select] = useState(0),
    [vertex, pick] = useState(0);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    id: number;
    from: Point;
    before: Layout;
    index: number;
    wall: boolean;
  } | null>(null);
  const items = [layout.teacher, ...layout.seats],
    item = items[selected] ?? items[0],
    outline = layout.outline;
  const { outside, overlap } = conflicts(layout, scale);
  const valid = validOutline(outline),
    custom = !isBox(layout, config.size);
  const count = Math.min(config.count, layout.seats.length);
  const needs = config.profiles.slice(0, count).filter((p) => p?.wheelchair).length;
  const error = !valid
    ? "Walls must form one closed shape without crossing."
    : outside.size
      ? "Move the red furniture inside the walls."
      : overlap.size
        ? "Separate the overlapping red furniture."
        : !layout.seats.length
          ? "Place at least one seat."
          : layout.seats.filter((s) => s.aisle).length < needs
            ? "Mark more seats as aisle accessible."
            : "";
  function remember(prev: Layout) {
    save((h) => [...h.slice(-49), prev]);
  }
  function change(next: Layout) {
    remember(layout);
    set(next);
  }
  function patch(base: Layout, i: number, values: Partial<Item>) {
    return i === 0
      ? { ...base, teacher: { ...base.teacher, ...values } }
      : { ...base, seats: base.seats.map((s, j) => (j === i - 1 ? { ...s, ...values } : s)) };
  }
  function point(e: PointerEvent): Point {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
    return [p.x, p.y];
  }
  const snap = ([a, b]: Point): Point => [
    Math.max(0, Math.min(x, Math.round(a * 10) / 10)),
    Math.max(0, Math.min(y, Math.round(b * 10) / 10)),
  ];
  function begin(e: PointerEvent, index: number, wall = false) {
    e.stopPropagation();
    if (wall) pick(index);
    else {
      select(index);
      choose("move");
    }
    svg.current!.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, from: point(e), before: layout, index, wall };
  }
  function move(e: PointerEvent) {
    const action = drag.current;
    if (!action || action.id !== e.pointerId) return;
    const { before, index, from, wall } = action;
    const pos = wall ? before.outline[index] : [before.teacher, ...before.seats][index].at;
    const [a, b] = point(e),
      at = snap([pos[0] + a - from[0], pos[1] + b - from[1]]);
    set(
      wall
        ? { ...before, outline: before.outline.map((p, j) => (index === j ? at : p)) }
        : patch(before, index, { at }),
    );
  }
  function drop() {
    if (drag.current && drag.current.before !== layout) remember(drag.current.before);
    drag.current = null;
  }
  function place(e: PointerEvent) {
    if ((tool !== "desk" && tool !== "chair") || layout.seats.length >= 36) return;
    change({
      ...layout,
      seats: [...layout.seats, { at: snap(point(e)), angle: 0, kind: tool, aisle: false }],
    });
    select(items.length);
  }
  function resetShape(shape: Point[]) {
    change({ ...layout, outline: shape });
    pick(0);
    choose("wall");
  }
  const L: Point[] = [
    [0, 0],
    [x, 0],
    [x, y * 0.6],
    [x * 0.66, y * 0.6],
    [x * 0.66, y],
    [0, y],
  ];
  const step = (axis: number, n: number) => {
    const next: Point = [...item.at];
    next[axis] += n;
    change(patch(layout, selected, { at: snap(next) }));
  };
  return (
    <dialog ref={dialog} className="editor" onCancel={close} aria-label="Edit layout">
      <header>
        <h2>
          <PenTool />
          Edit layout
        </h2>
        <button
          onClick={() => {
            const last = history.at(-1);
            if (last) {
              set(last);
              save(history.slice(0, -1));
              select(0);
              pick(0);
            }
          }}
          disabled={!history.length}
        >
          <Undo2 />
          Undo
        </button>
        <button aria-label="Discard changes" onClick={close}>
          <X />
        </button>
      </header>
      <div className="workbench">
        <div className="drawing">
          <div className="segment">
            {(
              [
                ["move", "Move", Move],
                ["desk", "Desk", Plus],
                ["chair", "Chair", Armchair],
                ["wall", "Walls", PenTool],
              ] as const
            ).map(([id, text, Icon]) => (
              <button key={id} aria-pressed={tool === id} onClick={() => choose(id)}>
                <Icon />
                {text}
              </button>
            ))}
          </div>
          <svg
            ref={svg}
            aria-label="Drag furniture or wall corners"
            viewBox={[-0.45, -0.45, x + 0.9, y + 0.9].join(" ")}
            onPointerMove={move}
            onPointerUp={drop}
            onPointerCancel={drop}
            onPointerDown={place}
          >
            <defs>
              <pattern id="meter" width="1" height="1" patternUnits="userSpaceOnUse">
                <rect width="1" height="1" fill="white" stroke="#d5e1e9" strokeWidth=".025" />
              </pattern>
            </defs>
            <polygon
              fill="url(#meter)"
              stroke={valid ? "#385971" : "#c43b32"}
              strokeWidth=".07"
              points={outline.join(" ")}
            />
            {!custom && config.board !== "none" && (
              <path d={`M0 ${y * 0.2} v${y * 0.6}`} stroke="#16796b" strokeWidth=".16" />
            )}
            {items.map((s, i) => {
              const [w, h] = dimensions(s, scale),
                bad = outside.has(i) || overlap.has(i),
                active = i === selected && tool !== "wall";
              const color = bad ? "#c43b32" : active ? "#008679" : i ? "#58748b" : "#ac692c";
              return (
                <g
                  key={i}
                  transform={`translate(${s.at}) rotate(${s.angle})`}
                  style={{ cursor: "grab", pointerEvents: tool === "wall" ? "none" : "auto" }}
                  onPointerDown={(e) => begin(e, i)}
                >
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx=".06"
                    fill={bad ? "#fee1dc" : active ? "#baf3e4" : i ? "#e4edf6" : "#f9dfbd"}
                    stroke={color}
                    strokeWidth={active ? 0.055 : 0.026}
                  />
                  <path d={`M${i ? -w / 2 : w / 2} 0 l${i ? 0.1 : -0.1} -.08 v.16Z`} fill={color} />
                  {s.kind === "desk" && (
                    <rect
                      x={w * 0.25}
                      y={-h * 0.28}
                      width={w * 0.21}
                      height={h * 0.56}
                      rx=".03"
                      fill={color}
                    />
                  )}
                  <text
                    transform={`rotate(${-s.angle})`}
                    x="0"
                    y=".067"
                    fontSize=".2"
                    fontWeight="600"
                    textAnchor="middle"
                    fill="#1d354c"
                  >
                    {i || "T"}
                  </text>
                  {s.aisle && <circle cx={w * 0.38} cy={-h * 0.38} r=".058" fill="#006ee5" />}
                </g>
              );
            })}
            {tool === "wall" &&
              outline.map(([a, b], i) => {
                const [d, f] = outline[(i + 1) % outline.length],
                  mid: Point = [(a + d) / 2, (b + f) / 2];
                return (
                  <g key={i}>
                    <g
                      style={{ cursor: "copy" }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const points = outline.slice();
                        points.splice(i + 1, 0, mid);
                        change({ ...layout, outline: points });
                        pick(i + 1);
                      }}
                    >
                      <circle
                        cx={mid[0]}
                        cy={mid[1]}
                        r=".16"
                        fill="white"
                        stroke="#007e74"
                        strokeWidth=".025"
                      />
                      <text
                        x={mid[0]}
                        y={mid[1] + 0.08}
                        textAnchor="middle"
                        fontSize=".25"
                        fill="#007e74"
                      >
                        +
                      </text>
                    </g>
                    <circle
                      cx={a}
                      cy={b}
                      r=".16"
                      stroke="white"
                      strokeWidth=".03"
                      fill={vertex === i ? "#e98424" : "#007e74"}
                      style={{ cursor: "grab" }}
                      onPointerDown={(e) => begin(e, i, true)}
                    />
                  </g>
                );
              })}
          </svg>
          <div className="gridnote">
            {x} × {y} m · {valid ? area(outline).toFixed(1) + " m²" : "Invalid outline"} · 1 m grid
            · 10 cm snap
          </div>
        </div>
        <div className="inspector">
          {tool === "wall" ? (
            <>
              <h3>Room shape</h3>
              <button onClick={() => resetShape(rectangle(config.size))}>Rectangle</button>
              <button onClick={() => resetShape(L)}>L-shaped room</button>
              <p>
                Drag a corner. Tap + on any wall to add a corner. Furniture outside the outline
                turns red.
              </p>
              <button
                disabled={outline.length <= 3}
                onClick={() => resetShape(outline.filter((_, i) => i !== vertex))}
              >
                Remove selected corner
              </button>
              {outside.size > 0 && (
                <button
                  onClick={() => {
                    change({
                      ...layout,
                      seats: layout.seats.filter((_, i) => !outside.has(i + 1)),
                    });
                    select(0);
                  }}
                >
                  Remove outside seats
                </button>
              )}
            </>
          ) : (
            <>
              <h3>{selected ? "Seat " + selected : "Teacher · T"}</h3>
              <label>
                Furniture
                <select
                  value={item.kind}
                  onChange={(e) =>
                    change(patch(layout, selected, { kind: e.target.value as Item["kind"] }))
                  }
                >
                  {selected ? (
                    <>
                      <option value="desk">Desk & chair</option>
                      <option value="chair">Chair only</option>
                    </>
                  ) : (
                    <>
                      <option value="lectern">Lectern</option>
                      <option value="table">Regular table</option>
                      <option value="standing">Standing only</option>
                    </>
                  )}
                </select>
              </label>
              <button
                onClick={() => change(patch(layout, selected, { angle: (item.angle + 45) % 360 }))}
              >
                <RotateCw />
                Rotate · {item.angle}°
              </button>
              <p>
                X {item.at[0].toFixed(2)} m · Y {item.at[1].toFixed(2)} m
              </p>
              <div className="arrows">
                {["←", "↑", "↓", "→"].map((s, i) => (
                  <button
                    key={s}
                    onClick={() => step(i === 0 || i === 3 ? 0 : 1, i < 2 ? -0.1 : 0.1)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {selected !== 0 && (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={item.aisle}
                      onChange={(e) => change(patch(layout, selected, { aisle: e.target.checked }))}
                    />
                    Aisle accessible
                  </label>
                  <button
                    onClick={() => {
                      change({
                        ...layout,
                        seats: layout.seats.filter((_, i) => i !== selected - 1),
                      });
                      select(0);
                    }}
                  >
                    <Trash2 />
                    Remove seat
                  </button>
                </>
              )}
              <p>
                {tool === "move"
                  ? "Drag furniture to move it. Arrows show facing direction. Blue dots mark aisle seats."
                  : "Tap an empty spot on the floor to add a " + tool + "."}
              </p>
              <button
                disabled={!layout.seats.length}
                onClick={() => {
                  change({ ...layout, seats: [] });
                  select(0);
                }}
              >
                Clear seats
              </button>
            </>
          )}
          <p>
            {layout.seats.length} / 36 seats · {count} students
          </p>
          {count < config.count && <p>Applying will lower attendance to {count}.</p>}
          {custom && (
            <p className="notice">
              Custom shape · layout only. Wall fixtures and acoustic analysis require a rectangle.
            </p>
          )}
        </div>
      </div>
      <footer>
        <button onClick={() => apply(undefined)}>Restore grid</button>
        <span role="status">{error}</span>
        <button className="primary" disabled={!!error} onClick={() => apply(layout)}>
          <Check />
          Apply layout
        </button>
      </footer>
    </dialog>
  );
}
