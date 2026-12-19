# APEX Intelligence

APEX Intelligence is a motorsport research application for exploring historical Formula 1 race timing, forecasting the next lap and comparing single-driver strategy scenarios. It is an independent project with no official Formula 1 affiliation.

**Start here:** [Project report](PROJECT_REPORT.md) · [Demonstration and reproduction guide](docs/research/WORKSTATION.md) · [Evaluation results](experiments/screened-v3/report.json)

## Hosted workstation

[Anatomy of Speed](https://apex-intelligence-lab.vercel.app) is a seven-chapter introduction. Scroll in either direction, click or drag the chapter strip, or jump straight to [Mission Control](https://apex-intelligence-lab.vercel.app/#mission). Sound is opt-in. Reduced motion switches scenes without the camera moves and particle transitions.

The film uses a WebGL 2 shader for focus, light and transitions over still artwork. Without WebGL the same chapters use CSS masks and canvas graphics. Anton, Instrument Serif, Manrope and Barlow Condensed are bundled with their licenses in [web/assets](web/assets).

Scroll forward or backward to follow the car through an illustrated wet corner. The path, oversteer and tyre spray are choreographed for the film. Reduced motion shows a fixed view of the bend. Later chapters carry the selected telemetry window, race, simulated stop or scored lap into the corresponding workspace.

The film uses original generated artwork. The speed trace shows five-second averages for driver 1 at Lusail in 2023. The transition to the circuit outline is illustrative. The telemetry does not include corner coordinates. Circuit outlines are adapted from [Tomislav Bacinger’s f1-circuits](https://github.com/bacinger/f1-circuits) under the [MIT license](web/assets/circuits-LICENSE.txt).

Run `node scripts/build-site.mjs` to create the deployable site in `dist/`. To regenerate the published records after a verified research build, run `PYTHONPATH=. .venv/bin/python scripts/export_hosted.py` first.

## Run locally

On the configured project Mac, run the following from the repository root and open [Mission Control](http://127.0.0.1:8765/#mission). Stop the server with Ctrl+C.

```sh
./scripts/start.sh
```

For a fresh checkout, use Python 3.12. The dependency lock was tested on Apple Silicon. Raw snapshots and trained binaries are excluded from Git. Rebuilding requires network access and can produce different results if the provider has revised historical records.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-lock.txt
.venv/bin/python -m apex.rebuild
APEX_LOCAL_BUILD=1 .venv/bin/python -m apex.validate_release
APEX_LOCAL_BUILD=1 ./scripts/start.sh
```

## Explore the application

| Workspace | Main task |
|---|---|
| Mission Control and Race Replay | Select a race, compare drivers and scrub historical laps, tyre stints and reported events. |
| Pace Forecast | Reproduce a scored prediction or enter three consecutive completed lap times. |
| Strategy Lab | Compare staying out with alternative one-stop schedules under explicit assumptions. |
| Telemetry Studio and Anomaly Centre | Inspect synchronized five-second samples and investigate statistical flags. |
| Research Lab | Review chronological splits, model comparisons, residuals and provenance. |
| Race Engineer | Inspect the evidence for a selected lap, telemetry window or submitted strategy. |

## Forecast performance

The final model recorded **0.781 seconds mean absolute error** across 2,286 screened laps from three held-out races. Repeating the latest lap gave 0.873 seconds. The nominal 80% interval covered 87.7% of targets. Historical screening and a small number of independent races limit generalisation to future events.

## Architecture and repository

| Location | Contents |
|---|---|
| `apex/` | Python ingestion, checksums, filtering, scikit-learn and PyTorch experiments, scenario engine and FastAPI routes |
| `configs/` | Source manifests, chronological partitions and experiment protocols |
| `experiments/` | Versioned aggregate results, audits and verification records |
| `web/` | HTML, CSS, JavaScript modules, SVG charts and locally served assets |
| `tests/` and `scripts/` | Automated tests, browser checks and local launcher |
| `docs/` | Design decisions, research methods, data limitations and learning guides |
| `data/` | Local snapshots, processed Parquet tables and model artifacts |

## Verify the frozen release

```sh
OMP_NUM_THREADS=1 .venv/bin/python -m pytest -q
OMP_NUM_THREADS=1 .venv/bin/python -m apex.validate_release
```

The release check requires the frozen local artifacts. For a regenerated release use the local-build command above. Browser checks use Chrome, Playwright Core and axe-core as described in the demonstration guide. The running API exposes its [OpenAPI schema](http://127.0.0.1:8765/openapi.json).

## Data and use

OpenF1 supplies historical timing and telemetry. Jolpica supplies separate pit records for corroboration. The application runs on loopback. Review provider terms before redistributing data or hosting the service. See the [source assessment](docs/research/DATA_FEASIBILITY.md).
