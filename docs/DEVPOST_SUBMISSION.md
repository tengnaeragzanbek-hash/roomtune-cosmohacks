# RoomTune — Devpost submission copy

> Paste each section into the matching Devpost field. Items in `<!-- TODO -->` must be filled or deleted before submitting. Keep every claim consistent with the README.

---

## Project name

**RoomTune**

## Tagline (≤ 60 characters)

**Fix echoey classrooms for free — right in your browser.**

Alternates:
- *Hear your classroom before you fix it.*
- *Free classroom acoustics planning, no hardware needed.*

## Division & location

Middle/High School Division · Kazakhstan · Theme: *Tech for Student & Community Life*

---

## Inspiration

Many of our classrooms are concrete and glass. When the teacher talks, the sound keeps bouncing, and by the back row words blur together. It's worse for classmates with hearing differences and for anyone learning in a second language. Professional acoustic software and calibrated microphones cost more than a school's yearly budget, and the free calculators online just average the whole room and try to sell you panels. We wanted something any teacher could open in a browser, for free, and get an honest answer: *where do I put the few panels I can afford, and who should sit where?*

## What it does

RoomTune is a free, browser-only classroom acoustics **screening and planning** tool.

1. **Describe the room** — size, materials, windows, doors, whiteboard.
2. **Describe the class** — empty, light clothing, or winter coats (coats soak up a lot of sound); a noise scenario from Quiet (35 dBA) to Group work (58 dBA); noise sources like an open street window, HVAC or a hallway door; and students' needs — better left ear, better right ear, wheelchair aisle, lecture or group discussion.
3. **Set a budget** — RoomTune picks which large wall and ceiling zones to treat and builds a seating plan.
4. **See and hear the result** — speech clarity (U50) and reverberation (RT60) **as ranges**, before vs. after; a 3D view; and a **headphones Before/After** audio preview.
5. **Take it to the principal** — one-click printable one-page plan, or a share link.

## How we built it

- **Next.js + TypeScript + Tailwind**, deployed on **Vercel** — no backend, no database, no logins. App state lives in the URL hash (`#cfg=...`), so plans are shareable and private.
- A **Web Worker** runs the acoustics engine and optimiser off the main thread.
- **Macro zones** (24–40 zones, each ≥ 1.2 m) instead of tiny squares, so the model stays physically meaningful at speech wavelengths and every suggestion is a real panel.
- **Image-source early reflections** + **Arau-Puchades** late decay (x, y, z directions kept separate), cross-checked against Eyring and Fitzroy.
- **U50** as the main score, plus C50, DRR, and a clearly labelled *uncalibrated* scenario STI estimate.
- **Robust optimiser** that prefers plans which still work when material and occupancy assumptions vary.
- **Three.js** 3D scene and **Web Audio API** convolution for the audio preview.
- An offline **Python `/validation`** suite comparing the engine against reference calculations, with error bars.

## Challenges we ran into

- **The Ceiling-Only Trap.** For a bare concrete 9.0 × 6.5 × 3.2 m classroom with only the ceiling treated, the standard Eyring formula says ≈ 0.58 s — a pass against the 0.6 s guideline. Keeping the axes separate (Arau-Puchades) gives ≈ 0.86 s, a fail, and Fitzroy gives ≈ 1.42 s. The bare side walls still echo. We had to design the whole tool around *not* trusting a single average.
- **Being honest about uncertainty.** Without a calibrated mic, any single number would be fake precision. We show ranges everywhere and say plainly where the physics breaks down (below ~3 × the Schroeder frequency, ≈ 340–540 Hz in a classroom).
- **Seating as a puzzle.** A noisy street window, students who hear better on opposite sides, and a wheelchair aisle all pull the plan in different directions.
- **Speed in the browser.** Running thousands of room variations without freezing the page meant moving everything into a Web Worker. `<!-- TODO: add real numbers, e.g. optimisation time on a school laptop -->`

## Accomplishments we're proud of

- A tool that is **100% free and private** — nothing leaves the user's device.
- It **catches a mistake** the free calculators make.
- Accessibility is **built into the optimiser**, not added afterwards.
- A teacher can go from "this room is echoey" to a **printed one-page plan** in minutes.
- `<!-- TODO: validation result in one line, e.g. "Engine matches reference RT60 within X% across N cases" — only once Teammate 2's charts exist -->`

## What we learned

`<!-- TODO: make this personal — each teammate one line. Starter ideas: -->`
- Room acoustics: why reverberation, early reflections and background noise each matter for speech.
- That a formula can be "correct" and still give the wrong decision if its assumptions don't fit the room.
- How to keep heavy computation responsive in a browser with Web Workers.
- How to communicate uncertainty without hiding behind it.

## What's next for RoomTune

- Optional phone-mic **clap test** to roughly anchor the model to a real room (still clearly labelled as uncalibrated).
- **Russian and Kazakh** translations.
- More room shapes (L-shaped rooms, sloped ceilings).
- Piloting with teachers at `<!-- TODO: school, only if confirmed -->` and collecting before/after feedback.

## Built with

`nextjs` `typescript` `react` `tailwindcss` `web-workers` `threejs` `web-audio-api` `vercel` `python`

## Links

- Live demo: `<!-- TODO -->`
- GitHub: https://github.com/tengnaeragzanbek-hash/roomtune-cosmohacks
- Video: `<!-- TODO -->`

---

## Judge quick-read: how RoomTune maps to the criteria

| Criterion | Why RoomTune scores |
|---|---|
| **Creativity** | Turns an invisible problem (echo) into something you can **see** (3D zones), **hear** (Before/After on headphones) and **print**. Treats seating for hearing differences as part of the acoustics problem, not an afterthought. |
| **Functionality** | Full flow works end-to-end in the browser: input → optimise → results with ranges → audio preview → one-page PDF → share link. No install, no login, no backend to fail. |
| **Technical implementation** | Axis-aware Arau-Puchades decay cross-checked against Eyring/Fitzroy; image-source early reflections; U50/C50/DRR; macro-zone optimisation that respects wavelength limits; robust optimisation under uncertainty; Web Worker; Three.js; Web Audio convolution; offline Python validation. |
| **Impact & theme fit** | *Tech for Student & Community Life*: clearer classrooms help every student, especially those with hearing differences and second-language learners. Free and hardware-free, so underfunded schools can actually use it. |
| **Presentation** | Plain-English Methodology tab, honest limitations up front, a 2.5-minute demo with a headphones moment, and validation charts with error bars. |

---

## Honesty statement (keep in the submission)

RoomTune is a **screening & planning tool only** — an uncalibrated geometric acoustics model with explicit uncertainty bands; not a substitute for ISO 3382 measurement or audiological assessment. We do not claim measured STI, certification, or clinical results. AI tools were used as drafting/coding assistants; see the AI Tools Disclosure in our README.
