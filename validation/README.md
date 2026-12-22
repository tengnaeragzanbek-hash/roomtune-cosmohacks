# RoomTune offline validation

See the [validation report](VALIDATION_REPORT.md) for the live TypeScript parity checks, Monte Carlo comparison, room input format and chart recommendations. The two live checks require Node 24 and a RoomTune checkout alongside the Python environment.

**Screening and planning only.** These checks cover a few controlled rooms. RoomTune is uncalibrated and cannot replace ISO 3382 measurements or audiological assessment. This folder runs independently of the website.

## What the checks show

| Check | Observed result | Scope |
| --- | --- | --- |
| [First 50 ms](charts/early_reflections.png) | All 262 reflected paths per band matched. Maximum absolute energy error was 0.0000034 dB. | One uniform, empty shoebox and one receiver. |
| [Uneven absorption](charts/nonuniform_tail.png) | Eyring gave 0.58 s and Arau-Puchades gave 0.86 s. Hybrid medians ranged from 0.91 to 3.45 s as scattering changed. | The formulas agree with the TypeScript implementation. Their agreement with a simulated room depends on scattering. |
| [Two classroom recordings](charts/sim_to_real.png) | The untuned box overestimated RT60 by 1.18 and 1.25 s. It underestimated C50 by 3.58 and 2.38 dB. | Two positions in one classroom, at the 1 kHz octave. This tests a simplified ShoeBox model. |
| [Strategies](charts/example_ablation_01.png) and [sensitivity](charts/example_sensitivity_02_300.png) | Two illustrative classrooms, three common spending caps, six strategies. | Example runs of the optimizer. The team's official benchmark remains pending. |

## Reproduce the results

Run these commands **inside this folder** using Python 3.12. The reference environment used Python 3.12.14. The pinned packages include pyroomacoustics 0.11.1. Installation needs internet access. The scripts run offline once the dependencies and any optional recordings are local.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe validate_early_reflections.py
.\.venv\Scripts\python.exe validate_nonuniform_tail.py
.\.venv\Scripts\python.exe run_ablation.py
```

On macOS or Linux use `python3.12 -m venv .venv` and `.venv/bin/python`. Each plot in [charts](charts/) has a matching numerical report in [results](results/). Rerunning a script replaces its corresponding outputs. The optional recording comparison has its own command below.

### 01 · Image-source check

[engine.json](examples/engine.json) comes from the [RoomTune engine at b2b8fe5](https://github.com/tengnaeragzanbek-hash/roomtune-cosmohacks/tree/b2b8fe52a15cb6a5a12a393851c9f7560e8dbf08/src/engine). For the 9 × 6.5 × 3.2 m room, the source is at (1.2, 3.1, 1.55) m and the receiver at (6.8, 4.35, 1.2) m. Sound speed is 343 m/s. All six surfaces have energy absorption 0.05 at 500, 1000, 2000 and 4000 Hz. There is no scattering, air loss, occupancy or source directivity.

The Python reference enumerates ShoeBox images out to a conservative reflection order. It squares pressure damping and corrects for path length relative to the direct path. Because every band has the same absorption, they share one reference calculation. The comparison uses individual path energies without phase interference. It pairs arrivals by minimum total timing difference, using energy to break ties. The direct arrival is checked separately. The script fails on missing paths, timing errors above 0.01 ms, or path or summed reflected energy errors of 0.5 dB or more. This numerical precision describes implementation agreement only.

### 02 · Uneven absorption

The vertical axis uses 0.35 on both floor and ceiling. The four vertical walls use 0.05. This effective-axis test approximates a treated ceiling and a bare floor. It keeps the room empty and disables air loss.

| Formula | RT60 in seconds |
| --- | ---: |
| Sabine | 0.66 |
| Eyring | 0.58 |
| Arau-Puchades | 0.86 |
| Fitzroy | 1.42 |

Each hybrid run uses image sources through order 3, 20,000 rays, 16 kHz sampling, a 0.5 m receiver radius and a 4 s time limit. The estimator fits the backward-integrated energy decay from −5 to −25 dB and extrapolates to 60 dB. Seeds 2026–2030 give these median estimates and full ranges.

| Scattering | Median (s) | Range (s) |
| ---: | ---: | ---: |
| 0% | 3.45 | 3.43–3.46 |
| 5% | 1.91 | 1.75–2.00 |
| 10% | 1.33 | 1.26–1.35 |
| 20% | 0.91 | 0.89–0.94 |

Nearly horizontal paths can keep reflecting between bare walls. Scattering redirects some energy toward treated surfaces. In this setup the specular simulation exceeds Fitzroy, so Fitzroy cannot serve as a guaranteed upper bound. Five seeds show simulation variability at fixed settings. Real material uncertainty is larger in scope.

### 03–04 · Strategy comparison and sensitivity

[benchmark.example.json](examples/benchmark.example.json) uses illustrative room inputs with actual TypeScript output. Both rooms use 20 seats, a forward-facing teacher, a lecture scenario, light clothing and the engine's assumed prices. The second room has glazing and an open-window background noise scenario. No student identities or classroom records are included. The spending caps are $150, $300 and $600. Each method may leave money unspent.

The optimizer trains on six scenarios and evaluates locked plans on 26 held-out scenarios. The charts subtract the original mean score from each strategy's mean. This composite score combines worst-fifth and average utility with reverberation and treatment-count penalties. It is measured in points. The random bars use the engine's two-sided 95% Student t interval across 50 seed means, shifted by the same original score. That interval is conditional on the test scenarios. It describes variation from random placement only.

The tornado chart keeps the $300 plan fixed and changes one input at a time. Its outcome is the mean U50 in dB across all seats under nominal geometry. The four sweeps vary absorption scale, background level, teacher level and occupancy absorption. Reducing occupancy leaves the receiver grid fixed. The optimizer's native per-zone training gains are a different quantity.

**Importing the team's benchmark.** Run `python run_ablation.py path/to/benchmark.json` with the environment active. The example provides the complete format. Use a UTF-8 JSON object with an explicit boolean `example`, a revision string, and a `runs` list. Use `example: false` only for a verified replacement export. Example filenames start with `example_`.

| Field in each run | Required content |
| --- | --- |
| `room`, `budget`, `truncated` | Room name, numeric USD cap and `false`. Include the same three caps for at least two rooms. |
| `benchmarks` | Five rows named `original`, `uniform`, `back`, `ceiling`, `roomtune`, each with numeric `cost` and `score.mean`. |
| `randomBaseline` | Engine row named `random` with `seeds` equal to 50, `cost.range`, `score.mean` and `scoreCI95` containing two absolute score endpoints. |
| `sweep` | Optional. Include `baseline` in dB and `factors` with `label`, `low`, `high`, `lowU50`, `highU50`. Each supplied sweep generates one tornado plot. |

If the export omits sweeps, the script generates only strategy comparisons. Use the run's room name and budget alongside the unmodified optimizer output. Omit private data. The complete example also preserves the plans, costs and additional acoustic metrics for inspection.

### 05 · Comparison with measurements

Download the [Classroom omnidirectional ZIP](https://isophonics.net/files/irs/classroomOmni.zip) from the [Centre for Digital Music dataset](https://isophonics.net/content/room-impulse-response-data-set). Keep it outside the repository. Pass either the ZIP path or the extracted Omni folder.

```powershell
.\.venv\Scripts\python.exe sim_to_real_template.py "$HOME\Downloads\classroomOmni.zip"
```

Use `--only 35x10y.wav` or `--only 35x35y.wav` for one position. Both 96 kHz recordings and simulations are analyzed at 16 kHz with the same 1 kHz octave filter. Onset is the first sample reaching 10% of peak amplitude. C50 compares energy during the first 50 ms after onset with all later energy. The [report](results/sim_to_real.json) includes WAV hashes, fit quality and five simulations per location.

The approximate 9 × 7.5 × 3.5 m box uses uniform absorption 0.05 and scattering 0.10. The grid gives estimated on-axis distances of 2.95 and 5.45 m. Heights and wall offsets are assumptions. The model omits the actual furnishings, source radiation pattern and individual surface properties. The two errors illustrate the cost of using a generic box. They cannot quantify RoomTune's accuracy across schools.

**Attribution.** Centre for Digital Music, Queen Mary, University of London. Rebecca Stewart and Mark Sandler, “Database of Omnidirectional and B-Format Impulse Responses,” ICASSP 2010. The archive includes [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The derived classroom figure and metrics are shared under the same license. Processing includes resampling, octave filtering and extraction of decay and clarity metrics. No WAV files are redistributed.

## Optional TypeScript regeneration

Python uses the bundled JSON by default. To regenerate it, point the Node 24 adapters at a local checkout of the pinned revision with `src/engine` and `src/data`. The adapters load the original modules without editing the app. From this folder, with the checkout one directory above, run the following commands.

```powershell
$revision = git -C .. rev-parse HEAD
node export_engine.mjs .. $revision engine.local.json
node export_benchmark.mjs .. $revision benchmark.local.json
.\.venv\Scripts\python.exe validate_early_reflections.py engine.local.json
.\.venv\Scripts\python.exe validate_nonuniform_tail.py engine.local.json
.\.venv\Scripts\python.exe run_ablation.py benchmark.local.json
```

## AI assistance and review

| Files | Codex assistance and automated checks |
| --- | --- |
| `common.py`, `requirements.txt` | Prepared dependencies, chart styles and acoustic metrics. Checked imports, package compatibility and a known exponential decay. |
| `engine_root.mjs`, `export_engine.mjs`, `export_benchmark.mjs`, `examples/*.json` | Prepared the offline adapters and example inputs. Ran the pinned engine, checked the reflection export and generated six strategy runs. |
| `validate_early_reflections.py`, `validate_nonuniform_tail.py` | Implemented and ran the comparison checks, formula cross-checks and scattering sweep. |
| `run_ablation.py`, `test_validation.py` | Built plots, input checks and regression tests. Tested missing paths, altered energy, bad intervals, incomplete grids and budget violations. |
| `sim_to_real_template.py` | Loaded two public WAVs and compared their measured metrics with an uncalibrated simulation. |
| `charts/*.png`, `results/*.json`, `README.md` | Generated and inspected the outputs, documented assumptions and drafted the handoff. |

Human review is pending. Before submission, record who reran each check, what they inspected and any edits they made. Keep changes on the `validation` branch under `validation/`. The project lead reviews and merges the pull request.
