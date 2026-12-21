import { badge, heat, label, overlay, type SceneProps } from "./classroom";
import { dimensions, furnitureScale, isBox, rectangle } from "./layoutModel";
export default function Blueprint(p: SceneProps) {
  const [x, y] = p.g.size;
  const layout = p.config.layout,
    teacher = layout?.teacher;
  const [w, h] = teacher ? dimensions(teacher, [1, 1]) : [0.72, 1.03];
  return (
    <svg
      className="blueprint"
      viewBox={[-0.5, -0.5, x + 1, y + 1].join(" ")}
      aria-label="Classroom floor plan"
    >
      <polygon
        points={(layout?.outline ?? rectangle(p.g.size)).join(" ")}
        fill="white"
        stroke="#415875"
        strokeWidth=".06"
      />
      {isBox(layout, p.g.size) &&
        p.g.zones.map((z) =>
          z.parts.map(([a, b, c, d], i) => {
            const tint = overlay(p, z),
              f = z.face;
            const color =
              tint ??
              (z.kind === "board"
                ? "#192847"
                : z.kind === "window"
                  ? "#78c6ea"
                  : z.kind === "door"
                    ? "#c17b47"
                    : null);
            if (!color) return null;
            const vertical = f === "front" || f === "back",
              top = f === "ceiling";
            return (
              <rect
                key={z.id + "-" + i}
                x={vertical ? (f === "front" ? -0.08 : x - 0.08) : a}
                y={top ? b : vertical ? a : f === "left" ? -0.08 : y - 0.08}
                width={vertical ? 0.16 : c - a}
                height={top ? d - b : vertical ? c - a : 0.16}
                fill={color}
                opacity={top ? 0.42 : 1}
                stroke="white"
                strokeWidth=".02"
              />
            );
          }),
        )}
      <g
        transform={`translate(${p.input.teacher[0]} ${p.input.teacher[1]}) rotate(${teacher?.angle ?? 0})`}
      >
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx=".06" fill="#cb9461" />
        <text x="0" y=".05" textAnchor="middle" fontSize=".16" transform="rotate(-90)">
          {teacher?.kind === "standing" ? "T" : "Teacher"}
        </text>
      </g>
      {p.input.seats.map(({ position: [a, b] }, i) => {
        const hot = p.layer === "Seat map" && p.scores.length > 0;
        const seat = layout?.seats[i],
          chair = seat?.kind === "chair";
        return (
          <g
            key={i}
            transform={`translate(${a} ${b}) rotate(${seat?.angle ?? 0}) scale(${furnitureScale(p.g.size, p.config.rows, p.config.cols).join(" ")})`}
            role="button"
            tabIndex={0}
            aria-label={"Seat " + (layout ? i + 1 : label(i, p.config.cols))}
            onClick={() => p.select(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") p.select(i);
            }}
            style={{ cursor: "pointer" }}
          >
            <rect
              x={chair ? -0.24 : -0.42}
              y={chair ? -0.24 : -0.42}
              width={chair ? 0.48 : 0.65}
              height={chair ? 0.48 : 0.84}
              rx=".07"
              stroke={p.selected === i ? "#ed8c34" : "#3a6576"}
              strokeWidth={p.selected === i ? 0.08 : 0.025}
              fill={hot ? heat(p.scores[i]) : "#e4ecff"}
            />
            <rect
              x={chair ? 0.17 : 0.27}
              y="-.24"
              width={chair ? 0.07 : 0.16}
              height=".48"
              rx=".04"
              fill="#2455ff"
            />
            <text
              transform={`rotate(${-(seat?.angle ?? 0)})`}
              x="0"
              y=".07"
              textAnchor="middle"
              fontSize={chair ? 0.14 : 0.19}
              fill={hot && p.scores[i] < -2.5 ? "white" : "#152638"}
            >
              {layout ? i + 1 : label(i, p.config.cols)} {badge(p, i)}
            </text>
          </g>
        );
      })}
      {p.input.scenario.sources?.map((s) => (
        <circle key={s.kind} cx={s.position[0]} cy={s.position[1]} r=".13" fill="#f72944">
          <title>{s.kind}</title>
        </circle>
      ))}
    </svg>
  );
}

