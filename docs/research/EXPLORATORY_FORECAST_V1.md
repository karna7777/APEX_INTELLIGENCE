# Exploratory next-lap comparison — v1

Run on 6 December 2026 using the frozen [candidate list](../../configs/phase2_candidate_sessions.json), [split and snapshot hashes](../../configs/phase2_exploratory_split.json), and code committed as `5bac664` before model fitting and test evaluation. The aggregate machine-readable [report](../../experiments/phase2-exploratory-v1/report.json) records all snapshot hashes, exclusions and metrics. Local model and prediction artifacts are in `data/experiments/phase2-exploratory-v1/` and are not committed. The raw source datasets remain local and are not redistributable by assumption.

## Scope and limitations

This is an **exploratory all-timed-lap experiment**, not the planned conditional green-flag/non-pit pace benchmark. It includes pit, neutralised and interrupted laps; OpenF1 returned HTTP 404 for pit records in two of the 16 sampled races, and the race-control feed has not been validated as a complete lap-level track-state label. Source timestamps and final corrected records are not proof of availability at the prediction cutoff. No features derived from target laps are used, but this availability limitation prevents a fully verified real-time leakage claim. A clean-lap label, group-specific evaluation and further temporal audits remain necessary. This work does not complete Phase 2.

The selected test races have now been inspected and are **consumed** for this exploratory analysis. They must not be reused as untouched final tests for later model or label development. Reserve and freeze a fresh chronologically appropriate final test before evaluating the future clean-pace benchmark.

## Data and evaluation

Sixteen races were predeclared from the 2023–2025 inventory. They contained 18,459 source lap rows; after requiring three consecutive previous/current timed laps and the next timed lap, 17,482 examples remained and 977 potential cutoff rows were excluded. Missing targets cannot be evaluated; the exclusion count also includes first and last laps and gaps. The example is `(race, driver, completed lap t)`; target is lap `t+1` in seconds. Features are lap number and lap durations through `t` only: three lags and their mean. No tyre, circuit, weather, telemetry or target-lap features are included.

| Partition | Races | Examples | Purpose |
|---|---:|---:|---|
| Training | 9 | 10,154 | Fit model and scaling |
| Validation | 2 | 2,106 | Select on MAE |
| Calibration | 2 | 1,846 | Calculate absolute-error interval radius after selection |
| Test | 3 | 3,376 | One exploratory held-out evaluation |

The race split is strictly chronological and disjoint; transformations are fit only on training data. Fixed random seed is 42. This small, non-random race sample and within-race dependence limit generalisation. Race-level walk-forward cross-validation, unseen-circuit/driver experiments, feature groups, and reliable condition labels have not yet been completed.

## Results

| Validation method | MAE (s) | RMSE (s) |
|---|---:|---:|
| Persistence | 1.841 | 5.616 |
| Rolling mean of three | 2.407 | 6.419 |
| Random forest | 7.955 | 46.882 |
| Linear regression | 9.001 | 11.403 |
| Training global mean | 9.085 | 10.175 |

Persistence was selected on validation MAE. A linear model using only the last lap had validation MAE 8.611 s; this narrow ablation does not establish a general feature ranking. On the three held-out races, selected persistence achieved MAE **1.552 s** and RMSE **4.442 s**; the three-lap rolling baseline had MAE 1.793 s and RMSE 4.430 s. Race-level persistence MAE was 2.006 s at Monaco, 1.188 s at Monza and 1.292 s at Yas Marina. These values are conditional on the eligible all-timed-lap sample and are not results for green-flag pace.

The nominal 80% absolute-residual interval used a calibration radius of 4.460 s (width 8.920 s). Observed coverage on the pooled test examples was 93.42%; per-race coverage was 91.34%, 94.55% and 95.07% respectively for Monaco, Monza and Yas Marina. Calibration contains only two races, laps within races are dependent, and future conditions shift; this is an empirical observation, not a coverage guarantee.

Post-run training-data investigation found 17 training lap records above 300 seconds, including several lap-65 records in the 2023 Zandvoort race; race-control records contain a red flag on lap 64. These extreme records are retained in the experiment and may affect squared-loss fitting; the observed correlation does not by itself quantify their contribution. The model ranking must not be interpreted as a clean comparison of methods under normal green-flag conditions.

## Reproduction and next steps

Use the exact local snapshots specified by the frozen config, the Python environment and recorded versions, then run `.venv/bin/python -m apex.forecast configs/phase2_exploratory_split.json --output data/experiments/NEW_DIRECTORY`. The command refuses to overwrite an experiment. Reproduction is limited by provider data rights and availability; a fresh fetch may produce different hashes. Running again should reproduce numerical results up to platform/library variation; training duration may vary. Treat later runs as reproduction, not a new independent test.

Next, audit pit and track-state event completeness and timestamp uncertainty; define and test an honest, conservative target eligibility rule; establish fresh held-out races and race-grouped walk-forward validation; run the clean-lap benchmark and condition-specific error and uncertainty analyses. Record whether the data supports the stated research claim before promoting a model.
