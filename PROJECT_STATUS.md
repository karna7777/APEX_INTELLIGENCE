# Project status

Updated: 6 December 2026. Phase 0 approved; Phase 1 in progress. Python 3.12 environment, Git repository and an OpenF1 2023 Bahrain snapshot exist locally. A verified interim lap table and bounded telemetry sample are documented in [pilot findings](docs/data/PILOT_REPORT.md). FastF1 timing retrieval failed in this environment without credentials. No trained model, model metrics, application or deployment exists.

## Decisions to review

1. OpenF1 is the current pilot source after FastF1 timing retrieval failed; coverage, source rights and availability must be reviewed before scaling. The sources are not assumed interchangeable.
2. MVP target is a conditional next-lap forecast on eligible race laps, followed by calibrated uncertainty and a clearly conditional strategy simulator.
3. Whole-race chronological splits and a separate calibration period precede final held-out testing; held-out-circuit and driver studies are secondary.
4. Local Parquet and DuckDB are proposed; minimal infrastructure and no paid services. The interface and LLM follow validated research outputs.

## Next actions

Finish Phase 1 in [ROADMAP.md](ROADMAP.md): audit telemetry alignment against independent timing where possible, expand source and timestamp audits and the data dictionary, review rights, and audit multi-race endpoint coverage. The [candidate inventory](docs/data/RACE_INVENTORY.md) lists 70 completed races in 2023–2025; only Bahrain has a captured lap dataset. Exploratory resampling remains retrospective and is not ground-truth validated. Selective endpoint refresh records mixed-time provenance, but does not automatically detect changes. Select expanded seasons and lock the split manifest before modelling.

## Open issues

- Completeness beyond the pilot, event timestamp semantics, availability latency and repeatable logical-content reproducibility are unverified.
- FastF1 code licence and upstream data rights are distinct; redistribution and deployment permissions need review.
- Weather and stint metadata may be retrospectively updated; point-in-time availability must be verified or excluded.
- Simulator extrapolation across compound and pit choices is confounded; usefulness is not established.
- Python 3.12 dependencies have been installed and tested on this Mac; PyTorch MPS support and performance remain untested.
- Final numerical split dates, evaluation sample adequacy, and thresholds must be locked after inventory and before modelling.

## Handoff

Read the blueprint and linked documents. These are proposals, not implemented capabilities or experiment results. Preserve the untouched final test, record dataset manifests and research changes, and do not fabricate data, benchmark values or resume claims.
