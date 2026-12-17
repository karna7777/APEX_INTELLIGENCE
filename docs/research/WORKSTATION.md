# APEX historical research workstation

Independent, local research software. The primary task is predicting the duration in seconds of the next lap, conditional on retrospective screening. A driver can pit, encounter traffic or retire after the forecast. No model here knows that future. A point prediction and an empirical interval are estimates.

## Run and demonstrate

From the repository root, use Python 3.12 and install the locked dependencies as described in the README. On the original machine run `./scripts/start.sh`, then open [Mission Control](http://127.0.0.1:8765/#mission). Stop the foreground server with Ctrl+C. Keep it on loopback. There is no authentication or public hosting configuration.

1. Choose a race and driver in Mission Control. Select a comparison driver, open Race Replay and scrub the lap strip. Replay follows the selected lap by default. Turn off “Through selected lap” to inspect the complete trace. Stint and event controls jump to their reported lap. Blank sections represent missing or excluded observations.
2. Use “Inspect forecast” on a scored lap to replay the estimate from its three recorded input times, or enter three completed times in chronological order in Pace Forecast. Send the point estimate into Strategy Lab. Vary pit cost and degradation. Inspect the difference from staying out, including a two-second pit penalty sensitivity.
3. Inspect the two drivers in Telemetry Studio. The windows share clock time and may cover different track positions. Review flags in Anomaly Centre. A flag cannot establish a mechanical failure.
4. Review model selection and feature sensitivity in Research Lab. Race Engineer exposes a limited menu of evidence-backed answers and scenario calculations. It uses deterministic tools without a hosted language model, external prompts or API keys. Unsupported topics abstain. The [API schema](http://127.0.0.1:8765/openapi.json) describes the local routes.

## Reproduction and deployment boundaries

Run these commands from the root with the virtual environment active.

```sh
export OMP_NUM_THREADS=1
python -m pytest -q
python -m apex.validate_release
python -m apex.relative configs/screened_v3.json data/experiments/another-run
python -m apex.corroborate
python -m apex.sequence_study
```

The original release requires the exact private snapshots, model and Parquet files under data/. Source manifests, checksums and aggregate reports are versioned separately. Joblib can execute code. Only use trusted, locally generated artifacts. The API checks the registered model and prediction hashes and caches artifacts in memory. Restart after changing a release. The validation command checks the source and split hashes, replays predictions and exercises the API. Its latency measurement includes preprocessing and the warm forecast handler, excluding network and cold loading. The earlier v1 scenario audit reads v1 artifacts only.

For a **new checkout without data**, install the lock, review provider terms, then run `python -m apex.rebuild` with network access. It captures or reuses local OpenF1 snapshots, builds matched telemetry windows, trains the later benchmark and stores a separate local manifest. Use `APEX_LOCAL_BUILD=1 python -m apex.validate_release` and `APEX_LOCAL_BUILD=1 ./scripts/start.sh`. Updated provider records can change results. This path regenerates the workstation, not every archived experiment. Use a separate checkout for a new release. No binary model or licensed raw dataset is distributed. A provider outage or schema change may require investigation. For the optional separate audit of the original release, run `python -m apex.corroborate --fetch` before the offline check. For browser checks install playwright-core and axe-core on NODE_PATH, start the app and run `node scripts/browser-check.cjs` with Chrome installed.

## Data dictionary and leakage review

| Field | Meaning and permitted use |
|---|---|
| session_key, driver_number, lap_number | OpenF1 session, race-local driver number and completed cutoff lap t. Race groups are disjoint and chronological. Only lap number enters the model. |
| last_lap, lag2, lag3, rolling3 | Seconds for t, t−1, t−2 and their arithmetic mean. Require consecutive positive finite observations. Historical revisions and publication delays remain unknown. |
| median and offsets | Median of the three times and each time minus that median. A single unusually slow lap has less influence on the anchor. |
| target | Final recorded seconds for t+1. Never a feature. |
| date_start, race control, pit, stint, compound | Retrospective eligibility or descriptive slices only. The next recorded boundary is future information. Never use this mask to decide whether to issue a live forecast. |
| prediction, lower, upper | Seconds. Bounds add or subtract the held-out absolute-error radius. |
| speed, speed_step, throttle, braking, rpm, gear | Five-second sample summaries in km/h, maximum adjacent absolute km/h change, mean throttle percent, fraction with brake active, mean RPM and mean gear. Samples are irregular. |

[OpenF1](https://openf1.org/docs/) supplies the timing and telemetry. Its lap start is approximate. The screen requires a session-start message, the next consecutive boundary, agreement within two seconds of the recorded duration and no overlapping tracked interruptions with a two-second margin. It tracks sector warnings separately and keeps unresolved warnings open. It rejects flagged out-laps and their predecessors, events near recorded pit laps or timestamps, overlapping stints and laps within two positions of a stint edge. Missing pit, stint or control tables exclude the race. Historical inputs themselves may include interrupted laps. The rules are heuristic. They can miss deleted laps, unrecognised messages, missing events or inaccurate boundaries. They also remove many legitimate laps, including final laps. Audit counts for timing/control candidates precede intersection with contiguous examples.

[Jolpica pit stops](https://github.com/jolpica/jolpica-f1/blob/main/docs/endpoints/pitstops.md) provide a separate retrospective cross-check. Match race date and round, then driver IDs via race result numbers. Count retained targets on each reported pit lap or the following lap. This comparison cannot prove complete pit coverage, independent upstream provenance, green conditions or feature publication time. Keep its records separate from model fitting. Review [Jolpica terms](https://github.com/jolpica/jolpica-f1/blob/main/TERMS.md) and [OpenF1 access terms](https://openf1.org/) before external use. No redistribution or commercial clearance is asserted.

## Research decisions

The earlier [screened v1](../../experiments/screened-v1/report.json) selected an MLP in expanding validation. It averaged 1.004 s absolute error on 4,287 laps from five races. The forest averaged 0.807 s there. Those observed races became development data for v2. Comparisons between versions confound model and race changes. Use same-row baselines within each release.

The [v2 challenge](../../experiments/screened-v2/report.json) illustrates generalisation failure. Median-anchored boosting with absolute times won earlier validation at 0.669 s MAE. On 4,956 later laps its MAE rose to 3.027 s against 1.293 s for persistence. Baku alone averaged 10.280 s error. The [separate pit check](../../experiments/screened-v2/pit-audit.json) found no matching pit or following laps. This does not establish the cause of the model failure. These races were explicitly moved into development for v3.

The [final protocol](../../configs/screened_v3.json) removes absolute circuit pace from the learned correction. For completed laps of 90, 91 and 92 seconds, the three differences are +1, +1 and +2 seconds. Adding 17 seconds to all three leaves the correction unchanged and shifts the forecast by exactly 17 seconds. A histogram gradient boosting regressor estimates the median change under absolute loss. It adds that estimate to the last lap. The half-strength alternative adds half the correction. Six expanding validation folds selected the full correction by equal-race MAE. Calibration uses the absolute residual at rank ceil(0.8 × (n+1)) among 1,810 examples from two later races. This supplies a constant radius of 0.848 s. Race dependence and time shifts preclude a guaranteed coverage level. Read the [release assessment](../../PROJECT_STATUS.md) for final results.

The [sequence study](../../experiments/sequence-study/report.json) tested whether gating helps retain useful information over just three steps. Each network reads a batch × 3 × 1 sequence, combines its final 32-dimensional output with normalised lap number and predicts a correction to the last lap. Smooth L1 reduces the influence of large residuals. Backpropagation updates the recurrent weights through the three steps. All trials used 20 epochs and seed 42. On 1,693 development observations RNN, LSTM and GRU with Adam achieved 0.2874, 0.2896 and 0.2893 s MAE against 0.2908 for persistence. GRU with SGD achieved 0.2912 and Adam with weight decay 0.01 achieved 0.3012. One learning rate and seed cannot establish optimiser superiority. Temporal convolutions and attention would need evidence for longer useful histories. The short sequence and weak gains do not justify deploying them here.

The [telemetry study](../../experiments/telemetry-v1/report.json) retained 702 of 720 windows from two drivers in six development races. Robust scaling uses training medians and interquartile ranges. Four k-means clusters describe window patterns. The autoencoder compresses six features through a two-unit bottleneck and reconstructs them. Compare reconstruction error to the maximum absolute robust-scaled feature. Thresholds use the fourth race's 95th percentile. In 238 windows from the final two races, adding 60 km/h to maximum speed change triggered both detectors every time. Original flag rates were 5.88% and 1.68%. Original windows lack verified labels. Synthetic paired precision metrics cannot estimate field reliability.

Strategy assumes a fixed horizon and one driver. For n laps, initial pace p and wear w, total time is np + w n(n−1)/2. A stop adds pit loss once, resets wear and reduces subsequent base pace by the assumed gain. Exhaustive search includes staying out. The 5,000 paired draws share a pace offset and aggregate lap noise, with separate pit uncertainty shared across stop choices. The shared pace errors cancel in paired differences. Scenario percentiles depend on user noise assumptions, independent of the one-lap calibration interval. Traffic, tyre availability, regulations, fuel, weather, rival actions and causal compound effects are unmodelled. The [historical sensitivity check](../../experiments/screened-v1/scenario-audit.json) measured 3.456 s total MAE over 3,466 overlapping screened triples at assumed wear 0.12 s/lap. Alternative stops are unobserved. This is descriptive and cannot validate a pit recommendation.

## Portfolio and interview

A defensible summary is “Built a local motorsport research workstation with chronological race validation, interval calibration, telemetry anomaly experiments and seeded strategy comparisons. Implemented FastAPI inference, artifact verification and responsive browser workflows.” Report model numbers with the release, sample and target limitations. Avoid win probability, failure diagnosis and real-time claims.

Be prepared to explain why a random lap split leaks race context, why filtering on the next lap changes the estimand, why thousands of correlated laps do not imply thousands of independent races, and why a simulated time difference cannot identify the effect of a historical pit decision.
