# APEX Intelligence

Independent historical motorsport research. APEX runs locally and combines screened next-lap forecasting, replay, telemetry, anomaly analysis, strategy scenarios and evidence lookup. It has no official Formula 1 affiliation.

**Open [Mission Control](http://127.0.0.1:8765)** after starting the server. On the original Mac, run `./scripts/start.sh` from this directory. A fresh checkout needs the local datasets and model. After installing dependencies, follow the [rebuild and demonstration guide](docs/research/WORKSTATION.md).

The [current release](PROJECT_STATUS.md) achieved **0.781 s mean absolute error** on 2,286 screened laps in three later races. The previous-lap baseline measured 0.873 s. These are retrospective estimates with limited race coverage. See the [full results](experiments/screened-v3/report.json), [pit audit](experiments/screened-v3/pit-audit.json) and [verification](experiments/screened-v3/validation.json).

## Local setup

On the tested Apple Silicon Mac, Python 3.12 was used:

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-lock.txt
.venv/bin/python -m pytest -q
```

The lock is a pip freeze of the tested environment, not a cross-platform lock with package hashes. Installation requires network access; package compatibility on other machines is unverified. `pyproject.toml` records direct dependency ranges. Local data and the environment are excluded by `.gitignore`.

## Earlier pilot workflows

```sh
.venv/bin/python -m apex.openf1 --session-key 7953
```

This fetches historical session, laps, stints, weather, race control, pit and driver records from OpenF1; it writes raw responses, Parquet and a manifest to a new directory under `data/raw/openf1/`. Each run makes network requests and creates a new snapshot. Add `--reuse` to use the latest locally verified matching snapshot without network access; it does not check for upstream changes or expire snapshots. Requests use bounded retries and spacing; optional 404 responses are preserved and reported. Do not run repeatedly without need. Review [OpenF1 terms](https://openf1.org/) before redistribution or commercial use.

Refresh selected endpoints from a verified base without re-requesting the others: `.venv/bin/python -m apex.openf1 --session-key 7953 --base PATH_TO_SNAPSHOT --refresh weather race_control`. Each new snapshot records per-endpoint origin and retrieval time. The result may mix retrieval times; refresh is explicit, not automatic or row-level. See [snapshot provenance](docs/learning/DATA_SNAPSHOTS.md).

Create a schedule-only candidate inventory with `.venv/bin/python -m apex.inventory --years 2023 2024 2025`. This does not download or establish the quality of race data, and does not assign evaluation splits. The recorded pilot inventory is summarised in [race inventory](docs/data/RACE_INVENTORY.md).

Verify a saved snapshot without network access with `.venv/bin/python -m apex.verify PATH_TO_SNAPSHOT`. This checks recorded file hashes and logical equality between nonempty JSON and Parquet tables; it does not authenticate the manifest or establish data correctness.

Create the versioned interim lap table with `.venv/bin/python -m apex.normalize PATH_TO_SNAPSHOT`. The output under `data/interim/openf1/` is tied to the source manifest hash. It keeps invalid rows with quarantine flags and is retrospective, not model-ready. Repeating the command checks and reuses the existing output. Capture a bounded telemetry sample with `.venv/bin/python -m apex.telemetry --session 7953 --driver 1 --start 2023-03-05T15:10:00Z --end 2023-03-05T15:12:00Z`; requests are limited to five minutes.

For exploratory retrospective resampling, run `.venv/bin/python -m apex.align PATH_TO_INTERIM_LAPS PATH_TO_TELEMETRY_SNAPSHOT`. Defaults use a 250 ms grid, a 500 ms maximum sample age and a 1-second boundary flag; all can be configured with `--help`. Output paths are content-addressed by input manifests and parameters. This is not model-ready data: source lap boundaries are approximate, and assigning lap membership uses the next lap's start. See the [alignment guide](docs/learning/TELEMETRY_ALIGNMENT.md).

`python -m apex.ingest` is an experimental FastF1 adapter: timing feeds failed without credentials in the tested environment. It is not the validated pilot path. Do not add credentials to source or logs.

See [pilot findings](docs/data/PILOT_REPORT.md), [project status](PROJECT_STATUS.md) and [research plan](docs/research/ML_RESEARCH_PLAN.md). Data availability at prediction time is unverified; the exploratory features are not a verified production dataset. The following v1 studies are archived.

The [exploratory forecast report](docs/research/EXPLORATORY_FORECAST_V1.md) describes actual results and their limitations. Its local training command is `.venv/bin/python -m apex.forecast configs/phase2_exploratory_split.json --output data/experiments/NEW_DIRECTORY`; the exact frozen snapshots must exist locally. The reported test races have been consumed and cannot serve as an untouched final benchmark.

The [neural development report](docs/research/NEURAL_EXPLORATORY_V1.md) covers MLP and GRU training and CPU/MPS checks. It is validation-only and does not complete Phase 3; the clean-pace and fresh-test gates remain open.
