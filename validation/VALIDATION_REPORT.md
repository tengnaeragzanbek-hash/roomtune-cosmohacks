# RoomTune validation · Studio engine

**The early reflections and decay equations agree across implementations. The uncertainty ranges do not establish 90% coverage.** The model is uncalibrated and has no ISO 3382 certification. Use it for screening. The measured comparison covers two positions in one room.

## Reproduction and audit

Run from `validation/` with Python 3.12.14, `python -m pip install -r requirements.txt` in an active environment, and Node 24.22.3. PowerShell commands below assume the checkout at `6400b36` plus this validation branch. The engine files match `b2b8fe5`. Node reads the repository TypeScript directly, with no app build or npm install. The Python checks use pyroomacoustics 0.11.1.

| Check | Reproduce | Result on the reference machine |
| --- | --- | --- |
| Engine fixture | `node export_engine.mjs .. (git rev-parse b2b8fe5) examples/engine.json examples/room.json` | **PASS** · 262 paths per band, exact fixture reproduced |
| Optimizer fixture | `node export_benchmark.mjs .. (git rev-parse b2b8fe5) examples/benchmark.example.json` | **PASS · EXAMPLE** · Two modeled rooms × three caps, 50 random seeds each |
| Early paths | `python validate_early_reflections.py` | **PASS** · Largest error 0.00000338 dB and 0.00000495 ms. Limits are <0.5 dB and ≤0.01 ms |
| Tail and scattering | `python validate_nonuniform_tail.py` | **WARN** · Sabine 0.656 s, Eyring 0.584 s, Arau-Puchades 0.859 s, Fitzroy 1.422 s. Hybrid medians at 0/5/10/20% scattering were 3.45/1.91/1.33/0.91 s |
| Strategy plots | `python run_ablation.py` | **PASS · EXAMPLE** · Six methods and two fixed-plan sweeps. At $300 the modeled RoomTune gains were 8.07 and 8.54 score points |
| C4DM recordings | `python sim_to_real_template.py "$HOME/Downloads/classroomOmni.zip"` | **WARN** · Simulated minus measured RT60 +1.18/+1.25 s and C50 −3.58/−2.38 dB. See [download, attribution and license](README.md#05--comparison-with-measurements) |
| [Live parity](results/ts_parity.json) | `python ts_vs_python_parity.py --room examples/room.json` | **10 PASS · 7 WARN · 0 FAIL** · Maximum decay formula difference 4.44 × 10⁻¹⁶ s. Warnings cover five short spans, a clipped window and the hybrid gap |
| [Sensitivity](results/uncertainty_sweep.json) | `python uncertainty_calibration.py --room examples/room.json --samples 800 --seed 2026` | **WARN** · The analysis ranges contained 73.1% of modeled RT60 and 65.6% of U50 values in the expanded sweep |
| Regression tests | `python -m unittest -v` | **PASS** · 12 tests, including malformed fixtures, CI positioning, bounds and repeatability |

**Example inputs remain.** The PR #2 audit covered 27 substantive files plus one empty chart placeholder. Both Node exports, all seven Python reports and all seven original PNGs regenerated with no Git diff before restyling. The original nine tests passed. No synthetic measurements or hand-entered optimizer scores were found. The illustrative classroom geometry, material assumptions, example JSON and four example plots are still awaiting the team's official benchmark and site data. The analytic test signal in `test_validation.py` is a unit test only. The two public WAVs are the only measured inputs. The WAVs are excluded. The empty placeholder was removed.

## What the comparisons establish

- **Early sound.** A 9 × 6.5 × 3.2 m empty concrete room, one omnidirectional source and one receiver. The test compares normalized reflected energies from 0–50 ms after direct arrival at 500, 1000, 2000 and 4000 Hz. All four bands have the same absorption of 0.05. Identical absorption makes this one physical fixture.
- **Decay.** Both horizontal surfaces use 0.35, an effective vertical-axis treatment. Walls use 0.05. The specular hybrid median from five 20,000-ray runs exceeds Fitzroy. Arau-Puchades falls about 75% below that median. A 20% difference triggers a diagnostic warning by design. No simulation here serves as measured truth. The trap's estimated Schroeder frequency is 135.5 Hz from 2000√(RT60/V). Avoid extending these geometric results to low-frequency room modes.
- **Edge cases.** Independent Python axis means reproduce the four-band Arau-Puchades times for every case within 10⁻⁸ s. At 1 kHz, empty, light clothing, winter coats and one single-glazed side wall give 2.72, 1.79, 1.64 and 2.89 s respectively. The one-seat optimizer spent $0 at a zero cap and $2,134.31 at a $1 million cap. These are feasibility checks.
- **Geometry warnings.** The standard room has 31 editable zones and a 0.896 m front strip. The 3 × 2.8 × 2.5 m tiny room has 25 zones with a 0.467 m minimum span. Zone counts and areas pass, although the 1.2 m target fails. In the 32 × 19 × 8 m gym, the 80 ms absolute cutoff clips the 50 ms relative window beyond 10.29 m. Treat that receiver's early energy and U50 as incomplete. These findings are reported without modifying the application.

## Uncertainty and chart use

The sweep fixes one seat and eight alternating 12 mm PET ceiling zones. The paired control varies the same factors as `optimizer.scenarios()` with independent uniform draws for relative absorption (0.8–1.2), attendance (80–100%, rounded), noise (±3 dB), teacher position (±0.3 m per axis) and heading (±30°). The engine clamps absorption to [0.001, 0.95]. All sampled effective coefficients also satisfy [0.01, 0.99]. A common scale perturbs surfaces and panels together.

The expanded sweep adds equal chances of light or winter clothing and a uniform multiplier from zero to one on assumed air loss coefficients [0.001, 0.002, 0.005, 0.012] per metre. The separate stress case removes 0–20% of specular energy per bounce, with a single uniform scattering draw per room. It omits scattered returns and leaves the analytic late tail unchanged. The hybrid runs above separately examine scattering in decay. These are sensitivity assumptions. Field calibration requires additional measured rooms.

| Outcome | Expanded P5–P95 (width) | Analysis range (width) | Screen range (width) |
| --- | --- | --- | --- |
| 1 kHz RT60 in s | 1.04–1.54 (0.49) | 1.14–1.62 (0.49) | 1.07–1.72 (0.64) |
| Weighted U50 in dB | −2.89 to −0.67 (2.22) | −3.42 to −1.41 (2.01) | −3.69 to −1.17 (2.52) |
| Stress U50 in dB | −4.78 to −1.40 (3.37) | Same U50 range | Same U50 range |

Widths use unrounded endpoints. `analysis.analyze()` returns the selected treated seat's min–max over 26 held-out scenarios. `acoustics.screen()` uses a grid of 18 combinations with fixed teacher and clothing. PASS requires the engine range to contain both modeled percentiles. With the paired control, screen passed both metrics and analysis covered 81.9% of RT60 and 87.1% of U50 values. Both ranges missed at least one endpoint for both expanded metrics. Neither range carries a confidence guarantee.

**README and demo.** All eight [charts](charts/) are 2600 × 1400 at 200 dpi. Use [early paths](charts/early_reflections.png), [uneven treatment](charts/nonuniform_tail.png) and [uncertainty](charts/uncertainty_sweep.png) with the stated model limits. Keep the attribution and license with the [C4DM comparison](charts/sim_to_real.png). Keep the EXAMPLE label on [strategy 1](charts/example_ablation_01.png), [strategy 2](charts/example_ablation_02.png), [sensitivity 1](charts/example_sensitivity_01_300.png) and [sensitivity 2](charts/example_sensitivity_02_300.png).

## Next classroom

Copy [room.json](examples/room.json) to `classroom.json`. Enter dimensions, source and receiver coordinates in metres and the student count. Both points must be distinct and inside the room. Rerun the two live commands above with `--room classroom.json`. Together they took 6.7 seconds here. A second illustrative 8.2 × 6 × 3 m room passed with 298 paths and a 500-draw smoke test. Timing varies with geometry. The live checks preserve the controlled materials for comparison. The C4DM recording geometry remains tied to that dataset.

For fresh early and tail figures pass `classroom.json` as the final argument to the engine export, write to `engine.local.json`, then pass that file to both plotting scripts. These commands replace the matching reports and figures. The benchmark adapter accepts an optional fourth argument after the output path containing a `rooms` array like [the example](examples/benchmark.example.json). Keep generated examples labeled until the team supplies its reviewed export.

## AI Usage Note

Codex audited PR #2, read the TypeScript implementation, regenerated the exports and figures, and wrote the room input helper, Node probe, parity checks, seeded sensitivity sweep, chart theme, three additional tests and this report. It ran the commands above, inspected the charts and checked a second geometry. Human review of assumptions, site inputs and the final benchmark remains pending.
