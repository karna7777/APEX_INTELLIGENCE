# APEX Intelligence project report

**Scope:** Local historical research release and interface redesign through commit `56e934e`.

## 1. Executive summary

APEX takes historical race records from acquisition through model evaluation to an interactive workstation. Its strongest measured result is a 10.6% reduction in next-lap mean absolute error against repeating the previous lap on the same 2,286 screened observations. A user can select one of those observations, reproduce the forecast from its original inputs and use the estimate as the starting pace for a strategy scenario.

## 2. Data engineering and forecast definition

The pipeline captured 38 race snapshots spanning 2023–2026. It retains raw responses, Parquet tables, endpoint status and checksums. Verification checks file integrity and agreement between JSON and Parquet. The project also implemented selective refresh, timestamp normalization, duplicate and missing-value checks and bounded telemetry alignment. FastF1 timing retrieval encountered authentication limitations, so OpenF1 became the working source.

At the end of lap t, the forecast estimates seconds for lap t+1 using three consecutive completed lap times. A retrospective screen checks timing continuity, race-control interruptions, pit proximity and stint boundaries. The model receives historical lap features. The later events used for scoring do not enter its input. Two development races lacked pit records and were excluded. Exact green conditions and the original publication time of corrected values remain uncertain. [Data feasibility](docs/research/DATA_FEASIBILITY.md) · [Pit and stint audit](docs/data/PIT_STINT_AUDIT.md)

## 3. Research progression

| Study | What was tested | What was learned |
|---|---|---|
| Exploratory classical models | Previous lap, rolling mean, linear and tree models on all timed laps | Persistence won validation and achieved 1.552 s test MAE. Pit and interrupted laps made this a different target population. |
| Exploratory neural models | MLP and GRU residual forecasts on matched examples | MLP validation MAE was 1.768 s versus 1.841 s for persistence. Training ran on CPU and Apple MPS. |
| Screened v1 | Classical and neural models with expanding race folds | The validation-selected MLP scored 1.004 s MAE on 4,287 test laps. The forest scored 0.807 s there. |
| Screened v2 | Boosted corrections around a three-lap median | The validation winner scored 3.027 s MAE on six later races against 1.293 s for persistence. This failure motivated removing absolute pace from the learned correction. |
| Sequence study | RNN, LSTM, GRU, optimiser and regularisation comparisons | The best development result was 0.2874 s versus 0.2908 s for persistence. Two validation races and one seed provided little evidence for greater complexity. |
| Screened v3 | Boosted correction using lap number and pairwise changes in recent pace | Six chronological folds selected the full correction. Adding it to the latest time preserves the circuit’s pace level. |

Earlier test races became development data only for subsequent versions. Each final comparison uses later races. Different test populations prevent interpreting the version-to-version MAE changes as a single improvement curve. [Experiment records](experiments/) · [Research methods](docs/research/WORKSTATION.md)

## 4. Final evaluation

Thirty-three races were assigned to development before exclusions. Mexico City and São Paulo supplied 1,810 calibration examples. A held-out absolute-error quantile determined a 1.696 s interval width. The final three races were scored after selection.

| Race | Scored laps | Model MAE (s) | Previous lap MAE (s) | Interval coverage |
|---|---:|---:|---:|---:|
| Las Vegas | 660 | 1.511 | 1.629 | 83.9% |
| Lusail | 779 | 0.446 | 0.582 | 88.4% |
| Yas Marina | 847 | 0.520 | 0.553 | 90.0% |
| **Pooled** | **2,286** | **0.781** | **0.873** | **87.7%** |

Median absolute error was 0.227 s and 89.4% of estimates fell within one second. RMSE reached 3.702 s, reflecting occasional large misses. Screening retained 2,286 of 3,281 source rows. A Jolpica cross-check found zero retained targets on 100 listed driver/pit-lap pairs or their successor laps. Both sources may share upstream timing. [Final results](experiments/screened-v3/report.json) · [Pit cross-check](experiments/screened-v3/pit-audit.json)

## 5. Telemetry, anomaly detection and strategy

The telemetry study retained 702 of 720 five-second windows across two drivers and six races. It extracted speed, largest adjacent speed change, throttle, braking fraction, RPM and gear. Four clusters describe window patterns. A robust statistical detector and an autoencoder both flagged every synthetic 60 km/h increase in the speed-change feature across 238 test windows. Their original-window flag rates were 5.88% and 1.68%. Mechanical failures lack verified labels, and drivers at the same clock time can occupy different corners. [Telemetry report](experiments/telemetry-v1/report.json)

Strategy Lab enumerates staying out and stopping once after each eligible lap. Inputs specify initial pace, horizon, wear, fresh-tyre gain, pit loss and noise. It compares expected time, paired differences, percentiles and sensitivity to an extra two seconds of pit loss across 5,000 seeded draws. A historical three-lap stay-out check measured 3.456 s total MAE at assumed wear of 0.12 s per lap. Counterfactual stops, traffic, legality and causal tyre effects remain assumptions or exclusions. [Scenario audit](experiments/screened-v1/scenario-audit.json)

## 6. Product and engineering delivery

FastAPI serves cached artifacts and checks the model and prediction hashes. Read-only context routes verify snapshot hashes before serving driver, stint, pit and race-control details. Training runs separately from inference. The application loads its JavaScript workspaces on demand.

The redesign replaced the sidebar with workspace navigation and an event-led opening featuring original illustrative car artwork. A shared lap cursor connects Mission Control, Replay, Pace Forecast and the contextual engineer. Solid observed traces, dashed forecasts, uncertainty intervals and explicit gaps distinguish evidence types. Telemetry uses its own synchronized sample clock. Strategy exposes stop timing and sensitivity, while Research Lab presents folds, baseline comparisons, residual distributions and source hashes. Race Engineer uses deterministic evidence and scenario tools. [Design exploration and audit](docs/design/DIRECTIONS.md) · [Workstation guide](docs/research/WORKSTATION.md)

## 7. Verification and readiness

The locked environment passed 40 Python tests with four dependency deprecation warnings. The release check reproduced all 2,286 saved predictions. Earlier retraining in two local environments produced byte-identical reports and prediction files. Chrome exercised all eight views at desktop, tablet and phone widths. Accessibility scans reported zero violations for the selected rules across 24 inspected states. Checks also covered keyboard interaction, reduced motion, report retries, missing optional context and forecast service recovery.

The delivered system supports local historical demonstrations and reproducible offline study. Live forecasts need point-in-time data validation. Broader performance claims need additional unseen races. Real fault diagnosis needs labelled events, and public hosting requires deployment security and a rights review. [Release assessment](PROJECT_STATUS.md) · [Verification artifact](experiments/screened-v3/validation.json)
