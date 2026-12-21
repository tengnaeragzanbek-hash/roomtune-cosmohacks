import { useEffect, useState, useRef } from "react";
import { Printer, Download, FileText, Link2, Braces, X } from "lucide-react";
import { markdown, overview, tables, type Report } from "../engine/exportPlan";
import { encodeConfig } from "../engine/share";
import type { Config } from "./classroom";
import "./plan.css";

export function Sheet({ report: p, toggle }: { report: Report; toggle?: (index: number) => void }) {
  const [x, y] = p.config.size;
  const summary = overview(p);
  return (
    <div className="sheet">
      <h1>RoomTune · {p.title}</h1>
      <p>{summary[0]}</p>
      <strong>{summary[1]}</strong>
      <svg
        role="img"
        aria-label="Floor plan with seat IDs and teacher"
        viewBox={[-0.35, -0.35, x + 0.7, y + 0.7].join(" ")}
      >
        <polygon points={p.outline.join(" ")} stroke="#213c4d" strokeWidth=".055" fill="white" />
        <text
          x={p.teacher[0]}
          y={p.teacher[1] + 0.08}
          fontSize=".29"
          textAnchor="middle"
          fill="#086054"
          fontWeight="bold"
        >
          T
        </text>
        {p.seats.map((s) => (
          <g key={s.id} transform={`translate(${s.position[0]} ${s.position[1]})`}>
            <circle r=".23" fill="#ebf6f4" stroke="#31666f" strokeWidth=".017" />
            <text textAnchor="middle" y=".06" fontSize=".17" fill="#192d43">
              {s.id}
            </text>
          </g>
        ))}
      </svg>
      <p>T = teacher · Circles show seat IDs. Match IDs with the student list below.</p>
      {summary.slice(2).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {tables(p).map((t) => (
        <table key={t.title}>
          <caption>{t.title}</caption>
          <thead>
            <tr>
              {t.headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      <div className="site-check">
        <h3>Site checklist</h3>
        {p.checklist.map((t, i) => (
          <label key={t}>
            {toggle ? (
              <input type="checkbox" checked={p.completed.includes(i)} onChange={() => toggle(i)} />
            ) : (
              <span>{p.completed.includes(i) ? "[x]" : "[ ]"}</span>
            )}
            {t}
          </label>
        ))}
      </div>
      <h3>Limitations</h3>
      {p.caveats.map((c) => (
        <p key={c}>{c}</p>
      ))}
      <p>
        <b>{p.disclaimer}</b>
      </p>
    </div>
  );
}

function download(p: Report, format: "md" | "json") {
  const body = format === "md" ? markdown(p) : JSON.stringify(p, null, 2);
  const url = URL.createObjectURL(
    new Blob([body], {
      type: format === "md" ? "text/markdown;charset=utf-8" : "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "RoomTune-plan." + format;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function PlanTools({
  config,
  report,
  close,
  toggle,
}: {
  config: Config;
  report?: Report;
  close: () => void;
  toggle: (index: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    link = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(""),
    [message, notify] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let live = true;
    setUrl("");
    notify("");
    encodeConfig(config)
      .then((hash) => {
        if (live) setUrl(location.origin + location.pathname + hash);
      })
      .catch(() => {
        if (live) notify("Could not create a link. Try the JSON download.");
      });
    return () => {
      live = false;
    };
  }, [config]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      notify("Room link copied.");
    } catch {
      link.current?.select();
      notify("Copy the selected link with Ctrl+C or your device’s Copy action.");
    }
  }
  return (
    <dialog className="planTools" ref={dialog} aria-label="Share and export" onCancel={close}>
      <header>
        <h2>
          <Download />
          Share & export
        </h2>
        <button aria-label="Close export" onClick={close}>
          <X />
        </button>
      </header>
      <h3>Share room settings</h3>
      <p>
        Anyone with the link can see layout, prices and numbered accessibility preferences. Audio
        stays private. Open the link and run Optimize room to recreate the plan.
      </p>
      <div className="copyRow">
        <input
          ref={link}
          aria-label="Room link"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <button disabled={!url} onClick={copy}>
          <Link2 />
          Copy link
        </button>
      </div>
      <p role="status">{message}</p>
      <p>
        {url &&
          ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
          "Local preview link. It works where this app runs at the same address. Use the deployed site for public links."}
      </p>
      <h3>Export plan</h3>
      {report ? (
        <>
          <div className="formats">
            <button
              onClick={() => {
                dialog.current?.close();
                close();
                window.print();
              }}
            >
              <Printer />
              Print / PDF
            </button>
            <button onClick={() => download(report, "md")}>
              <FileText />
              Markdown
            </button>
            <button onClick={() => download(report, "json")}>
              <Braces />
              JSON
            </button>
          </div>
          <p>
            {report.cost === null
              ? "Layout only. A treatment list requires a completed rectangular room optimization."
              : "The export uses the optimized plan even when viewing Before."}{" "}
            Choose Save as PDF in the print dialog. JSON includes student preferences.
          </p>
          <Sheet report={report} toggle={toggle} />
        </>
      ) : (
        <p role="alert">
          Resolve the aisle shortage or wait for optimization to finish before exporting.
        </p>
      )}
    </dialog>
  );
}
