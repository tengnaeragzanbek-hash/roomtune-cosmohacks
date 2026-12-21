# RoomTune

**Free, browser-only classroom acoustics screening and planning.**
Enter a classroom's size, surfaces, occupancy and noise, and RoomTune estimates how clearly speech will be understood, then suggests where acoustic panels and which seating plan would help most, within your budget. No hardware, no account, no server.

> **Screening & planning tool only** — uncalibrated geometric acoustics model with explicit uncertainty bands; not a substitute for ISO 3382 measurement or audiological assessment.

- **Live demo:** `<!-- TODO: Vercel URL -->`
- **Demo video:** `<!-- TODO: YouTube/Vimeo URL -->`
- **Devpost:** `<!-- TODO: Devpost project URL -->`

Built for **Cosmo Hacks 2026** · Theme: *Tech for Student & Community Life* · **Middle/High School Division** · Kazakhstan

---

## Table of contents

1. [Problem & real-world context](#problem--real-world-context)
2. [What RoomTune does](#what-roomtune-does)
3. [Key features](#key-features)
4. [Architecture](#architecture)
5. [The science, briefly](#the-science-briefly)
6. [Honest limitations & uncertainty bands](#honest-limitations--uncertainty-bands)
7. [Validation](#validation)
8. [Local setup & Vercel deploy](#local-setup--vercel-deploy)
9. [AI tools disclosure](#ai-tools-disclosure)
10. [Team](#team)

---

## Problem & real-world context

Many classrooms, especially in older or underfunded schools, are hard boxes of concrete, glass and painted plaster. Sound bounces around for a long time, so the teacher's words blur into each other. This hurts everyone, but it hurts most for students with hearing differences, students with attention or processing difficulties, and students learning in a second language.

> 📌 **Verified stats slot — fill in and link sources before submitting:**
> - `<!-- TODO: stat on typical classroom reverberation vs. 0.6 s guideline, with source link -->`
> - `<!-- TODO: stat on speech intelligibility / listening effort for non-native or hard-of-hearing students, with source link -->`
> - `<!-- TODO: local context — Kazakhstan / Central Asia school buildings, if a reliable source exists -->`

**Why existing tools don't solve it**

| Option | Problem for a school |
|---|---|
| Professional room-acoustics software (e.g. ODEON, EASE, Treble) | Licences and calibrated measurement microphones cost far more than most school budgets. `<!-- TODO: verify/link pricing claim -->` |
| Free manufacturer calculators | Usually a single whole-room average (Sabine/Eyring), tied to the maker's own panels, no seating, no noise, no audio preview. |
| Do nothing | The default — and the reason many rooms stay echoey for decades. |

RoomTune aims to be the free first step: a screening estimate a teacher can run in five minutes, that shows *where* to spend a small budget and *who* should sit where, with honest error bars.

---

## What RoomTune does

1. **Describe the room** — dimensions, wall/floor/ceiling materials, windows, doors, whiteboard.
2. **Describe the people** — occupancy (empty / light clothing / winter coats — coats absorb noticeably more sound), noise scenario, local noise sources, and student accessibility needs.
3. **Set a budget** — the optimiser picks which large wall/ceiling zones to treat and suggests a seating plan.
4. **Check the result** — RT60 and U50 ranges before vs. after, per-seat clarity, a 3D view, and a Before/After audio preview on headphones.
5. **Export** — print a one-page improvement plan to PDF, or share a link that reopens the exact setup.

---

## Key features

- **Macro-zone optimisation** — walls and ceiling split into 24–40 zones of at least 1.2 m, so every recommendation is a real, buyable panel and the physics stays valid at speech frequencies.
- **Axis-aware reverberation (Arau-Puchades)** — catches the *Ceiling-Only Trap* (see below) that whole-room averages miss.
- **Speech-first metrics** — `U50` as the main score (early speech vs. late echo **and** background noise), plus `C50`, `DRR`, and a clearly labelled *Scenario MTF-STI estimate (uncalibrated)*.
- **Robust budget optimiser** — prefers plans that still work when material and occupancy assumptions vary, not plans tuned to one lucky guess.
- **Accessibility-aware seating** — better-left-ear / better-right-ear preferences, wheelchair aisle, lecture vs. group-discussion layouts, distance from noisy windows, HVAC and hallway doors.
- **Noise scenarios** — Quiet 35 / Normal 42 / Open window 52 / Group work 58 dBA, plus localised sources.
- **Before/After audio** — Web Audio API convolves dry speech with simulated room impulse responses plus noise.
- **3D view** — Three.js scene showing zones, panels and seats.
- **One-page PDF plan** — `Ctrl+P` from the export view.
- **Share links** — full state encoded in the URL hash (`#cfg=...`); nothing is stored on a server.
- **Methodology tab** — plain-English explanations for teachers and judges, with limitations up front.

---

## Architecture

```
┌──────────────────────────── Browser (100% client-side) ────────────────────────────┐
│                                                                                    │
│  Next.js + TypeScript UI ──► Web Worker (acoustics engine + optimiser)             │
│   ├─ Room / people / budget forms        ├─ macro-zone builder                     │
│   ├─ Three.js 3D scene                   ├─ image-source early reflections         │
│   ├─ Web Audio A/B player ◄── RIRs ──────┤  Arau-Puchades / Eyring / Fitzroy       │
│   ├─ Methodology tab                     ├─ U50 / C50 / DRR / STI estimate         │
│   └─ Print-to-PDF plan                   └─ robust budget + seating optimiser      │
│                                                                                    │
│  State ◄──► URL hash  #cfg=...   (no backend, no database, no logins)              │
└────────────────────────────────────────────────────────────────────────────────────┘
          ▲ static hosting on Vercel

/validation  (offline Python, not shipped to users)
  └─ scripts + notebooks comparing the engine against reference formulas/cases → PNG charts
```

| Layer | Tech |
|---|---|
| UI | Next.js, React, TypeScript, Tailwind CSS |
| Compute | Web Worker (keeps the UI responsive during optimisation) |
| 3D | Three.js |
| Audio | Web Audio API (convolution) |
| Hosting | Vercel (static) |
| Validation | Python, offline, in `/validation` |

`<!-- TODO (engine owner): confirm folder names, e.g. src/engine/, src/worker/, and link them here -->`

---

## The science, briefly

**RT60** — time for sound to decay by 60 dB. Classroom guidelines (ANSI/ASA S12.60, UK BB93) are around **0.6 s**, with background noise around **35 dBA**.

**U50** — ratio of useful early sound (first 50 ms) to detrimental late sound plus noise. RoomTune's primary intelligibility score.

**Schroeder frequency** — `f_s = 2000 · √(T60 / V)`. Below about `3 · f_s` (≈ 340–540 Hz in a typical classroom) geometric acoustics is approximate, so optimisation focuses on 500–4000 Hz.

### The Ceiling-Only Trap

A bare concrete room, **9.0 × 6.5 × 3.2 m** (V = 187.2 m³, S = 216.2 m²). Only the ceiling is treated: walls `α_x = α_y = 0.05`, floor + ceiling average `α_z = 0.35`.

| Model | RT60 | vs. 0.6 s |
|---|---|---|
| Eyring (whole-room average) | **≈ 0.58 s** | false PASS |
| Arau-Puchades (x/y/z separate) | **≈ 0.86 s** | FAIL |
| Fitzroy | **≈ 1.42 s** | FAIL |

The average hides the bare parallel walls: sound still bounces side-to-side. RoomTune reports the axis-aware estimate and shows model spread as part of its uncertainty band.
*(Values recomputed from the standard formulas: 0.584 s, 0.859 s, 1.422 s.)*

---

## Honest limitations & uncertainty bands

- **Uncalibrated.** No measurement microphone; absorption coefficients come from typical published ranges.
- **Geometric acoustics.** Approximate below ~3 × Schroeder frequency; room modes and low-frequency boom are not predicted reliably.
- **Box-shaped rooms.** Irregular shapes, curved surfaces, open-plan spaces and heavy furniture add error.
- **Ranges, not points.** Every headline number is a range driven by material, occupancy and model uncertainty. We never present a single exact value as precise.
- **STI is an estimate.** Labelled *Scenario MTF-STI estimate (uncalibrated)* — never "measured STI".
- **Not clinical.** Seating suggestions do not replace audiological or specialist advice.
- **Not certified.** No test certificates, no clinical trials. For compliance or building works, measure to ISO 3382-2.

`<!-- TODO (engine owner): state how the uncertainty band is computed, e.g. Monte Carlo over N samples of α ± x%, occupancy, model choice -->`

---

## Validation

Offline Python scripts in [`/validation`](../validation) compare the engine against reference calculations and published cases.

> 📊 **Chart slots — Teammate 2 to add PNGs:**
>
> | Chart | File | What it shows |
> |---|---|---|
> | RT60: engine vs. reference formulas | `validation/plots/<!-- TODO -->.png` | `<!-- TODO -->` |
> | Error vs. reference, with error bars | `validation/plots/<!-- TODO -->.png` | `<!-- TODO -->` |
> | Ceiling-only trap sweep | `validation/plots/<!-- TODO -->.png` | `<!-- TODO -->` |
>
> `![RT60 validation](../validation/plots/TODO.png)`

`<!-- TODO: one-sentence summary of results with the actual error numbers, only after the charts exist -->`

---

## Local setup & Vercel deploy

**Requirements:** Node.js `<!-- TODO: version, e.g. 20 LTS -->` and npm.

```bash
git clone https://github.com/tengnaeragzanbek-hash/roomtune-cosmohacks.git
cd roomtune-cosmohacks
npm install
npm run dev          # http://localhost:3000
```

Production build check:

```bash
npm run build && npm run start
```

**Deploy to Vercel**

1. Import the GitHub repo at vercel.com → *Add New Project*.
2. Framework preset: **Next.js** (auto-detected). No environment variables are needed — there is no backend.
3. Deploy. Pushes to `main` redeploy automatically.

**Validation (optional, offline)**

```bash
cd validation
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt                       # <!-- TODO: confirm file exists -->
python <!-- TODO: script name -->.py
```

**Contributing:** see [`CONTRIBUTING.md`](../CONTRIBUTING.md). Never push straight to `main`; docs/UI work goes on `docs-ui`.

---

## AI tools disclosure

Cosmo Hacks asks teams to be transparent about AI use. We used AI assistants as drafting and coding helpers; **every line was reviewed, tested and edited by the team, and all design decisions, physics choices and numbers were checked by us.**

| Tool | Used by | What it helped with | What the team authored / verified |
|---|---|---|---|
| OpenAI Codex | `<!-- TODO: name -->` | `<!-- TODO: e.g. boilerplate for Web Worker messaging, Three.js scene setup -->` | `<!-- TODO: e.g. acoustics model choice, formulas, optimiser design, all testing -->` |
| Claude (Anthropic), via Claude Pro | `<!-- TODO: Пабло -->` | First drafts of `MethodologyTab.tsx` and `ExportPrintView.tsx` (layout, Tailwind styling, accessibility markup, placeholder example data); first drafts of this README's structure and wording, `DEVPOST_SUBMISSION.md` and `VIDEO_SCRIPT.md`; recomputed the Ceiling-Only Trap numbers as a cross-check. | Project idea, feature set and scientific claims came from the team's brief. Team to review all text, check every claim and source link, wire the components to real data, and test printing. `<!-- TODO: add what you changed -->` |
| `<!-- other tools, if any -->` | | | |

Not AI-generated: `<!-- TODO: e.g. core acoustics engine logic, validation scripts, demo recording, voice-over -->`

---

## Team

| Name | Role |
|---|---|
| `<!-- TODO -->` | Acoustics engine, Web Worker optimiser, 3D scene, Web Audio, deploy |
| `<!-- TODO -->` | Validation (`/validation`), charts |
| `<!-- TODO: Пабло -->` | Methodology & print UI, README, Devpost copy, video script |

Licence: `<!-- TODO: e.g. MIT -->`
