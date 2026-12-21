# RoomTune — Demo video script (2:30 / 150 s)

**Format:** screen recording + voice-over (optional face-cam in the corner for the intro/outro).
**Pace:** ~150 words per minute. Narration below is ~360 words, leaving room for pauses and the audio demo.
**Prep:** load a share link with the example room (9.0 × 6.5 × 3.2 m, bare concrete, winter coats, open window) so nothing is typed live. Record system audio for the A/B segment.

> ⚠️ **Disqualification check:** "Middle/High School Division" must be **spoken AND on screen within the first 5 seconds.** Don't cut the title card short in editing.

---

| Time | On screen | Narration (spoken) |
|---|---|---|
| **0:00–0:05** | **Title card:** "RoomTune" · large subtitle **"Cosmo Hacks 2026 — Middle/High School Division — Kazakhstan"** · small tagline "Free classroom acoustics planning". | "This is RoomTune, our project for Cosmo Hacks 2026, **Middle/High School Division**, from Kazakhstan." |
| **0:05–0:20** | Photo or quick clip of a bare concrete/glass classroom (your own, with permission; no students' faces). Text overlay: "Echo blurs speech." | "In a lot of our classrooms, the teacher's voice keeps bouncing off concrete and glass. By the back row, words blur together. It's hardest for students with hearing differences and for anyone learning in a second language." |
| **0:20–0:30** | Split screen: "Pro software + calibrated mic = $$$$" vs. "Free calculators = one average + sales pitch". Then RoomTune home screen. | "Pro acoustic tools cost thousands. Free calculators just average the room. RoomTune is free, runs entirely in your browser, and needs no hardware." |
| **0:30–0:45** | Fill in the room form (pre-loaded, just scroll): dimensions, materials, occupancy → **Winter coats**, noise → **Open window 52 dBA**. 3D view appears. Results panel: RT60 range, U50 range in red. | "We enter the room: nine by six-and-a-half metres, bare concrete. Winter coats on, window open. RoomTune estimates reverberation and speech clarity — always as a range, never a fake exact number. Right now: way too echoey." |
| **0:45–0:50** | Big overlay: **🎧 "Put on headphones — Before vs. After"** | "Put on headphones for this part." |
| **0:50–1:15** | Click **Before** → play ~8 s. Click **After** → play ~8 s. Waveform/RIR thumbnails side by side. Caption: "Simulated preview — not a recording of this room." | *(Before plays)* "This is the same sentence in the room as it is now…" *(After plays)* "…and after RoomTune's plan. Same voice, same noise, much less smear." |
| **1:15–1:40** | Switch to **Methodology tab → Ceiling-Only Trap** callout. Highlight bars: Eyring 0.58 s (amber "looks like a pass"), Arau-Puchades 0.86 s (red), Fitzroy 1.42 s (red), 0.6 s line. | "Here's a trap we found. Treat only the ceiling, and the common Eyring formula says 0.58 seconds — a pass. But keep the room's directions separate, with Arau-Puchades, and it's 0.86 — a fail. Sound is still bouncing between the bare side walls. A simple calculator would have told this school they were done." |
| **1:40–2:05** | Back to the app. Turn on accessibility needs: one student **better left ear**, one **better right ear**, one **wheelchair**. Noise source: **street window**. Click **Optimise**. Seats rearrange in 3D/plan view; tags L-ear / R-ear / wheelchair appear; panels light up on walls. Budget bar fills under limit. | "Now the seating puzzle. A noisy street window. Two students who hear better on opposite sides. A wheelchair that needs a clear aisle. Within a budget, RoomTune picks which wall and ceiling zones to treat, and seats each student where their better ear faces the teacher, away from the noise, with the aisle kept clear." |
| **2:05–2:20** | Open **Export** → print preview of one-page plan. Then cut to **validation chart** with error bars (Teammate 2's PNG). Overlay disclaimer text in full. | "The teacher prints a one-page plan for the principal. And we're honest about limits: here's our validation with error bars. RoomTune is a screening and planning tool, not a replacement for a real acoustic measurement or a hearing assessment." |
| **2:20–2:30** | End card: "RoomTune" · live URL · GitHub URL · **"Middle/High School Division · Kazakhstan"** · team names. | "RoomTune: free, private, and honest about uncertainty. Better-sounding classrooms for every student. Thanks for watching!" |

---

## Recording checklist

- [ ] Division spoken **and** shown in the first 5 s (watch the exported file to confirm).
- [ ] Total length ≤ 2:30 `<!-- TODO: confirm Cosmo Hacks' max video length on the Devpost rules page -->`.
- [ ] A/B audio is audible and not clipped; Before/After are level-matched so "After" doesn't win just by being louder.
- [ ] The "Simulated preview" caption is visible during audio.
- [ ] Numbers on screen match the README (0.58 / 0.86 / 1.42 s).
- [ ] Validation chart shown is the real one from `/validation` (no mock-ups presented as results).
- [ ] Disclaimer readable for at least 3 s.
- [ ] No students' faces or names without permission.
- [ ] Uploaded as public/unlisted on YouTube or Vimeo and linked on Devpost + README.

## Shorter lines if you run over

- 0:20–0:30 → "Pro tools cost thousands. RoomTune is free and runs in your browser."
- 1:15–1:40 → "Treat only the ceiling: Eyring says 0.58 seconds, a pass. Arau-Puchades says 0.86, a fail. The side walls still echo."
