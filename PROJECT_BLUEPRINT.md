# APEX Intelligence — Phase 0 blueprint

**Status:** proposed for review · **Date:** 5 December 2026 · **Scope:** independent research and decision support, not an official Formula 1 product. No data has been ingested and no model has been trained.

## Product and research

APEX is a local-first motorsport research workstation for a student researcher, ML engineer, or motorsport analyst. Its central question is how well public historical timing and context predict future race pace, how that performance generalises, and how forecast uncertainty affects simulated pit strategies. Portfolio value comes from defensible experiments and reproducible engineering, not a promised accuracy score or number of algorithms.

The initial contract is a **one-lap-ahead forecast**: immediately after driver D completes race lap t and the relevant records are available, predict the duration in seconds of lap t+1, conditional on a continued green-flag, non-pit lap. Inputs must be observable no later than that decision time. Evaluation labels are constructed retrospectively; a user cannot know in advance that the next lap will satisfy this condition. Therefore the product must label this as a conditional forecast and must not silently claim coverage for all race laps. Forecasts following a pit stop, interruptions and changing conditions need separate evaluation or abstention. See [research plan](docs/research/ML_RESEARCH_PLAN.md) for the precise eligibility and evaluation protocol.

## Feasibility and scope

| Capability | Assessment and dependency |
|---|---|
| Historical lap data and pace baselines | Feasible as a small local experiment, subject to source availability and an actual data-quality audit. |
| Uncertainty-aware pace forecast | Feasible as a research comparison; interval coverage under distribution shift is not guaranteed. |
| Strategy simulator | Feasible as a conditional scenario model after pace forecasting. Compound changes and pit decisions are observational and confounded; simulation is not causal proof of improvement. |
| Driver telemetry comparison | Feasible for selected matched laps if sampling, circuit alignment and missing data allow; car and context confound driver effects. |
| Anomaly detection | Feasible to flag unusual signals; real mechanical failure prediction is unsupported without appropriate labels. |
| Historical replay | Conditional on verified position/timestamp coverage; not live. |
| AI engineer | Later interpretation layer over actual evidence; no answer when evidence is absent. |
| Transformers, vision and radio NLP | Deferred: require a specific hypothesis, suitable data and rights, and comparison with cheaper baselines. |

Public data does not establish physical tyre wear, fuel load, component health or team strategy intent. Tyre age is a proxy, not wear; degradation is an estimated change in pace, confounded by fuel, traffic and track evolution. Source rights and commercial use remain a gate, not an assumption. Refer to [data feasibility](docs/research/DATA_FEASIBILITY.md).

## Architecture and decisions

One modular Python project separates ingestion, immutable snapshots, validation, point-in-time features, training, evaluation, inference and simulation. Parquet and a local DuckDB query layer suffice initially; FastAPI and a React/Next.js client arrive only after real outputs exist. PyTorch with MPS where supported and CPU fallback is a candidate for controlled neural experiments, not a guaranteed speedup. No version is pinned until Phase 1 installation is tested on the actual Apple Silicon environment. See [system design](docs/architecture/SYSTEM_DESIGN.md).

Primary decisions: forecast a conditional next lap before multi-step forecasts; split whole races chronologically; maintain an untouched final test set; compare baselines and models on identical eligible rows; reserve an independent calibration period; use no synthetic performance results; integrate model-driven simulation only after its inputs and limitations are validated. The single-session Phase 1 sample proves plumbing, not generalisation.

## Risks and controls

- **Leakage and hindsight:** field-level availability registry, backward as-of joins, split and window tests, replay-time audit.
- **Selection bias:** conditional clean-lap eligibility and exclusion rates are reported by race and condition; no all-lap performance claim.
- **Shift and limited independent races:** race-level holdouts, race-clustered uncertainty, unseen-circuit sensitivity and conservative interpretation.
- **Strategy confounding:** observed compound effects are associations; scenario comparisons are conditional, with sensitivity ranges and no win claims.
- **Telemetry quality:** audit missingness, alignment, resampling and quantisation before interpreting behaviour.
- **Cost and availability:** small representative sample first, cache and rate limits, local CPU baseline, time-box neural work.
- **Rights:** software licence does not automatically grant rights to upstream data, trademarks or redistribution; review terms before public deployment.

## Read next

[Roadmap](ROADMAP.md) · [Current status](PROJECT_STATUS.md) · [Research plan](docs/research/ML_RESEARCH_PLAN.md) · [Data feasibility](docs/research/DATA_FEASIBILITY.md) · [Concept mapping](docs/learning/CONCEPT_MAPPING.md) · [System design](docs/architecture/SYSTEM_DESIGN.md). Phase 1 begins only after review and approval.
