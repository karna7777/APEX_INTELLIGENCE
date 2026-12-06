# Project status

Updated: 6 December 2026. Phase 0 approved; Phases 1 and 2 are incomplete and Phase 3 is exploratory. Sixteen OpenF1 race snapshots and a bounded telemetry sample exist locally. [Classical](docs/research/EXPLORATORY_FORECAST_V1.md) and [neural](docs/research/NEURAL_EXPLORATORY_V1.md) experiments have run, but neither is the planned verified clean-pace benchmark. FastF1 timing retrieval failed in this environment without credentials. No application or deployment exists.

## Decisions to review

1. OpenF1 is the current pilot source after FastF1 timing retrieval failed; coverage, source rights and availability must be reviewed before scaling. The sources are not assumed interchangeable.
2. MVP target is a conditional next-lap forecast on eligible race laps, followed by calibrated uncertainty and a clearly conditional strategy simulator.
3. Whole-race chronological splits and a separate calibration period precede final held-out testing; held-out-circuit and driver studies are secondary.
4. Local Parquet and DuckDB are proposed; minimal infrastructure and no paid services. The interface and LLM follow validated research outputs.

## Next actions

Finish Phase 1 in [ROADMAP.md](ROADMAP.md): audit telemetry alignment against independent timing where possible, expand source/timestamp audits and the data dictionary, and review data rights. Sixteen predeclared races have been captured and their basic endpoint coverage checked; two returned 404 for pit records. Exploratory resampling remains retrospective and is not ground-truth validated. Selective endpoint refresh records mixed-time provenance, but does not automatically detect changes.

Finish Phase 2: validate conservative green-flag/non-pit eligibility, reserve a fresh untouched test set (the exploratory test is consumed), run grouped walk-forward validation and the clean-pace benchmark, evaluate conditions and intervals, and complete a leakage audit. Do not present the current all-timed-lap results as a clean pace model.

Finish Phase 3: compare neural and classical models under that verified protocol using a fresh final test, add justified controlled ablations and generalisation studies, and document uncertainty and deployment decisions. The MLP/GRU development run used the existing validation races and cannot establish held-out performance. An unauthenticated 2026 OpenF1 session inventory request returned HTTP 401; retry after the provider restriction clears or investigate another authorised data source. No causal reason for that particular response is established.

The [pit/stint audit](docs/data/PIT_STINT_AUDIT.md) found that a single lap-number offset does not consistently match pit events to stint starts across the sampled races. Do not use a fixed offset as a clean-lap label without resolving the discrepancies.

## Open issues

- Completeness beyond the pilot, event timestamp semantics, availability latency and repeatable logical-content reproducibility are unverified.
- FastF1 code licence and upstream data rights are distinct; redistribution and deployment permissions need review.
- Weather and stint metadata may be retrospectively updated; point-in-time availability must be verified or excluded.
- Simulator extrapolation across compound and pit choices is confounded; usefulness is not established.
- Python 3.12 and PyTorch 2.15.0 are installed. MLP and GRU forward/backward and exploratory training succeeded on both CPU and MPS (MPS required execution outside the sandbox); timings are single-run observations, not benchmarks.
- Final numerical split dates, evaluation sample adequacy, and thresholds must be locked after inventory and before modelling.

## Handoff

Read the blueprint and linked documents. These are proposals, not implemented capabilities or experiment results. Preserve the untouched final test, record dataset manifests and research changes, and do not fabricate data, benchmark values or resume claims.
