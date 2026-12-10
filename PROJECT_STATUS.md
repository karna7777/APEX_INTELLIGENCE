# APEX release assessment

11 December 2026 · Local historical research workstation

[Launch instructions and demonstration](docs/research/WORKSTATION.md) · [Research report](experiments/screened-v3/report.json) · [Source protocol](configs/screened_v3.json)

## Forecast validation

The workstation serves the model chosen by six expanding, whole-race validation folds. The 38 historical snapshots cover 2023–2026. Of 33 development races, two lacked pit records and were excluded. Mexico City and São Paulo supplied calibration. Las Vegas, Lusail and Yas Marina were evaluated after selection. All three test races are now consumed. A new prospective claim needs new unseen races.

| Test race | Screened laps | Model MAE (s) | Previous lap MAE (s) | Nominal 80% coverage |
|---|---:|---:|---:|---:|
| Las Vegas | 660 | 1.511 | 1.629 | 83.9% |
| Lusail | 779 | 0.446 | 0.582 | 88.4% |
| Yas Marina | 847 | 0.520 | 0.553 | 90.0% |
| Pooled | 2,286 | 0.781 | 0.873 | 87.7% |

The model reduced pooled mean absolute error by 10.6% against repeating the latest lap. Median absolute error was 0.227 s, 89.4% were within one second and RMSE was 3.702 s. The large gap between median error and RMSE reflects occasional large misses, especially in Las Vegas. The nominal interval was 1.696 s wide. Only 2,286 of 3,281 source lap rows yielded eligible examples. Three races provide very limited independent evidence. The report's race bootstrap is descriptive.

The [Jolpica audit](experiments/screened-v3/pit-audit.json) compared the retained targets with 100 distinct driver/pit-lap pairs. Zero targets overlapped a listed stop lap or its successor. This is partial corroboration. The two sources may share upstream timing. Exact green status, timing boundaries, revisions and publication latency remain unverified. FastF1 could not load timing without credentials during the prior retry.

## Delivery by phase

| Phase | Delivered | Remaining boundary |
|---|---|---|
| 0–1 | Blueprint, source research, cached snapshots, checksums, schema, timing and pit audits | Independent flag and as-of publication evidence |
| 2–3 | Classical and neural studies, chronological evaluation, ablation, permutation sensitivity, intervals, per-race and compound metrics, archived negative results | Prospective replication and broader circuit and driver studies |
| 4 | Two-driver telemetry, window features, clustering, robust and autoencoder anomaly scores | Independent alignment and real labelled anomalies |
| 5 | Deterministic and paired Monte Carlo stay-out or one-stop comparisons, sensitivity and retrospective three-lap check | Legal constraints, supported tyre effects and counterfactual validation |
| 6–7 | Local artifact registry, FastAPI, cached inference and eight responsive views | Public service security, hosting and source permissions |
| 8 | Structured evidence lookup and scenario explanations with abstention | No free-form language model or external provider |
| 9 | Locked environment, tests, artifact replay, local browser checks, demonstration and portfolio notes | No public deployment or live certification |

## Operational checks

The [release check](experiments/screened-v3/validation.json) replayed all predictions. Warm single-example handler latency over 100 calls was 5.14 ms median and 21.76 ms at the 95th percentile on the tested Mac. This excludes network time. Local data, environments and trained binaries stay outside Git. A fresh network rebuild may encounter changed source data. Never load untrusted joblib files.

The application is suitable for a local historical demonstration. Do not present the output as live race engineering advice, proven optimal strategy, mechanical diagnosis or guaranteed accuracy. Review upstream data rights before publishing. Earlier planning documents describe the original goals and may predate this release.

On 11 December, the locked Python 3.12 environment passed 39 tests with four dependency deprecation warnings. Retraining against the frozen snapshots in the original environment produced byte-identical prediction and report files. Chrome exercised all eight views at 1440 px and 390 px, including chart keyboard inspection and the driver handoff into replay. Local screenshots are under data/previews/. These checks do not establish cross-platform compatibility, full accessibility compliance or an identical rebuild from changing network sources.
