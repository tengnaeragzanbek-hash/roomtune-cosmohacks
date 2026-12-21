import { useState } from "react";
import { decay } from "../engine/acoustics";
import { interval } from "./classroom";
import type { Vec } from "../engine/geometry";

export default function Method({ size }: { size: Vec }) {
  const [vertical, setVertical] = useState(35),
    [horizontal, setHorizontal] = useState(5);
  const samples = [0.8, 1, 1.2].map((s) =>
    decay(size, [(horizontal * s) / 100, (horizontal * s) / 100, (vertical * s) / 100]),
  );
  return (
    <>
      <h3>How the math works</h3>
      <p>
        Try this separate experiment with your room dimensions. Change the average absorption of
        each surface pair. The ranges vary absorption by ±20% with an empty room and no air loss.
        These sliders leave your plan unchanged.
      </p>
      <div className="experiment">
        {(
          [
            ["Walls", horizontal, setHorizontal],
            ["Floor & ceiling", vertical, setVertical],
          ] as const
        ).map(([name, value, set]) => (
          <label key={name}>
            {name} · {value}%
            <input
              type="range"
              min={1}
              max={75}
              value={value}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="dataTable">
        <table>
          <thead>
            <tr>
              <th>Decay model</th>
              <th>Estimated RT60</th>
              <th>How it combines surfaces</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["sabine", "Sabine", "Linear equivalent absorption area"],
                ["eyring", "Eyring", "One mean absorption for all surfaces"],
                ["ap", "Arau-Puchades", "Geometric mean of axis decay times"],
                ["fitzroy", "Fitzroy", "Area-weighted arithmetic mean of axis times"],
              ] as const
            ).map(([key, title, explanation]) => {
              const v = samples.map((t) => t[key]);
              return (
                <tr key={key}>
                  <th>{title}</th>
                  <td>{interval([Math.min(...v), Math.max(...v)], 2)} s</td>
                  <td>{explanation}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        With equal absorption on all axes, the last three models agree. A very absorbent ceiling can
        leave strong horizontal reflections. RoomTune uses Arau-Puchades for the late tail.
      </p>
      <details>
        <summary>How sound reaches a seat</summary>
        <p>
          Mirror images of the teacher trace reflections across the room at 343 m/s. Direct sound
          and reflections up to 50 ms after it count as early energy. An 80 ms absolute cutoff can
          miss some distant reflections. The diffuse decay model supplies late energy.
        </p>
        <p>
          U50 = 10 log₁₀(early / (late + noise)). C50 omits noise. DRR compares direct sound with
          all reflected energy. We combine 500, 1000, 2000 and 4000 Hz using weights of 15%, 25%,
          35% and 25%. Below roughly three times the Schroeder frequency, wave effects limit this
          model.
        </p>
      </details>
      <details>
        <summary>How panels and seats are chosen</summary>
        <p>
          Search starts with gain per dollar and tries swaps and material changes within budget. The
          score weights the lowest fifth of seat utilities at 65% and the mean at 35%, with
          penalties for excess decay and installation complexity. It can miss a better plan.
        </p>
        <p>
          Lecture mode uses the Hungarian assignment algorithm. Discussion mode adds approximate
          speech from classmates and swaps seats. An aisle flag is mandatory for wheelchair
          assignments. Ear preference adjusts utility by up to ±3 dB using direction only. It is not
          clinical audiometry.
        </p>
      </details>
      <details>
        <summary>What the ranges mean</summary>
        <p>
          Six training cases and 26 held-out cases vary absorption, occupancy, noise, teacher
          position and facing. Ranges show the minimum and maximum across the simulated cases. The
          random strategy also shows a 95% confidence interval for its mean over 50 seeds. Neither
          captures all differences between the model and a real classroom.
        </p>
        <p>
          Rectangular geometry, simplified materials and synthetic noise limit accuracy. The audio
          preview is uncalibrated. Irregular layouts support visual planning only.
        </p>
      </details>
    </>
  );
}
