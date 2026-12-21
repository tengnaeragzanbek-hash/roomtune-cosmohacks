import { useState, useRef, useEffect } from "react";
import { Play, Square, Upload, LoaderCircle } from "lucide-react";
import { loadDry, render, gains } from "../engine/audio";
import type { AnalysisJob } from "../engine/analysis";

type Pair = { clips: AudioBuffer[]; name: string };
export default function Listener({ input, index, plan }: AnalysisJob) {
  const [file, setFile] = useState<File>(),
    [noise, setNoise] = useState(true),
    [matched, setMatched] = useState(false);
  const [active, setActive] = useState<number>(),
    [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const context = useRef<AudioContext | null>(null),
    source = useRef<AudioBufferSourceNode | null>(null);
  const version = useRef(0),
    cache = useRef<Pair | null>(null);
  function halt() {
    version.current++;
    const s = source.current;
    if (s) {
      s.onended = null;
      s.stop();
      s.disconnect();
      source.current = null;
    }
  }
  function stop() {
    halt();
    setBusy(false);
    setActive(undefined);
  }
  useEffect(() => {
    stop();
    cache.current = null;
    setMessage("");
    return halt;
  }, [input, index, plan, file, noise]);
  useEffect(
    () => () => {
      void context.current?.close();
      context.current = null;
    },
    [],
  );

  async function play(which: number) {
    stop();
    const id = version.current;
    setActive(which);
    setBusy(true);
    setMessage("Preparing audio…");
    try {
      const ctx = (context.current ??= new AudioContext());
      await ctx.resume();
      if (id !== version.current) return;
      if (!cache.current) {
        const { audio, name } = await loadDry(ctx, file);
        if (id !== version.current) return;
        const clips: AudioBuffer[] = [];
        for (const layout of plan ? [{}, plan] : [{}]) {
          clips.push(await render(input, index, layout, ctx.sampleRate, audio, noise));
          if (id !== version.current) return;
        }
        cache.current = { clips, name };
      }
      const { clips, name } = cache.current;
      const level = gains(
        clips.map((b) => b.getChannelData(0)),
        matched,
      );
      const player = ctx.createBufferSource(),
        gain = ctx.createGain();
      player.buffer = clips[which];
      gain.gain.value = level[which];
      player.connect(gain).connect(ctx.destination);
      source.current = player;
      player.onended = () => {
        if (id === version.current) {
          source.current = null;
          setActive(undefined);
          setMessage(name + " · Finished");
        }
      };
      player.start();
      setBusy(false);
      setMessage(name + " · Playing " + (which ? "after" : "before"));
    } catch {
      if (id === version.current) {
        stop();
        setMessage("Playback failed. Try the built-in pulses or a shorter WAV file.");
      }
    }
  }
  return (
    <div className="listener">
      <div className="listen-main">
        <div className="segment">
          {["True attenuation", "Level-matched clarity"].map((t, i) => (
            <button
              key={t}
              aria-pressed={matched === !!i}
              onClick={() => {
                stop();
                setMatched(!!i);
                setMessage("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="playback">
          {["Before", "After"].map((t, i) => {
            const playing = active === i,
              Icon = playing ? (busy ? LoaderCircle : Square) : Play;
            return (
              <button
                className={playing ? "playing" : ""}
                key={t}
                disabled={i === 1 && !plan}
                onClick={() => (playing ? stop() : play(i))}
              >
                <Icon className={playing && busy ? "animate-spin" : ""} />
                {playing ? (busy ? "Cancel" : "Stop") : "Play"} {t.toLowerCase()}
              </button>
            );
          })}
        </div>
        <p role="status">
          {message ||
            (file?.name ??
              (process.env.NEXT_PUBLIC_DRY_SPEECH === "yes" ? "Dry speech" : "Synthetic pulses"))}
        </p>
      </div>
      <div className="sound-controls">
        <label className="check">
          <input type="checkbox" checked={noise} onChange={(e) => setNoise(e.target.checked)} />
          Include background & local noise
        </label>
        <label className="filepick">
          <Upload size={16} />
          Choose a voice clip
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setFile(f);
              e.target.value = "";
            }}
          />
        </label>
        {file && <button onClick={() => setFile(undefined)}>Remove clip</button>}
        <p>Up to 10 seconds. Files stay in this browser.</p>
      </div>
      <p className="span">
        {matched
          ? "Both clips use equal RMS level to compare clarity."
          : "Both clips use the same gain to preserve relative volume."}{" "}
        Mono simulation of the teacher at the same seat, with a two-second impulse response. Start
        at low volume. {plan ? null : "Optimize the room to unlock After."}
      </p>
    </div>
  );
}
