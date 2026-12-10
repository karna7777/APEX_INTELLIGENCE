# Development roadmap

Estimates are rough **solo focused hours**, not calendar promises; learning, source gaps and debugging can substantially increase them. Phases have review gates, and later scope depends on evidence. This table records the original plan. The local historical workstation now spans all ten stages, with external evidence and public deployment gates still open. See [project status](PROJECT_STATUS.md).

| Phase | Objective and deliverables | Estimate | Acceptance and tests |
|---|---|---:|---|
| 0 | Feasibility, data rights, target, architecture, research and learning plan | 15–25 h | Documents specify assumptions and unresolved issues; review before Phase 1. Estimates include deeper follow-up review. |
| 1 | Local environment, one representative completed race, cached ingestion, Parquet snapshot, schema and quality report | 25–45 h | Re-run produces same logical records/manifest; duplicate, null, time and schema tests pass; failures and unavailable fields reported. No claim of multi-race generalisation. |
| 2 | Expand data, freeze splits, causal-time features, persistence/mean/rolling/linear and tree comparison, calibration | 45–80 h | Whole-race separation, no future features, train-only preprocessing, reproducible metrics on validation and untouched test, error/coverage and exclusion reports. Unit and integration tests cover leakage and splits. |
| 3 | MLP and one sequence model against identical rows and splits, recorded experiments | 35–65 h | CPU fallback and MPS tested if available; shapes, seeds, losses and resource costs recorded; no assumed DL superiority. Add other architectures only for a testable hypothesis. |
| 4 | Telemetry alignment, matched comparisons, anomaly baseline | 35–70 h | Alignment and missingness audited; synthetic anomaly results identified as such; case studies avoid failure claims. |
| 5 | Deterministic then probabilistic strategy scenarios using a validated model | 40–75 h | Unit tests for lap accounting, pit loss, constraints and random seed; uncertainty and sensitivity shown; unsupported extrapolation flagged. |
| 6 | Local experiment registry, model artifact interface and FastAPI | 25–45 h | Contract and integration tests; artifact provenance and inference latency measured; unavailable models return explicit errors. |
| 7 | Desktop-first frontend for actual outputs | 45–90 h | Accessible responsive core workflows, honest empty/error states, API integration and browser verification; historical data labelled. |
| 8 | Evidence-grounded race engineer, only if analytical tools exist | 25–50 h | Tool calls return traceable results; abstention and prompt-injection boundary tests; no invented numbers. |
| 9 | End-to-end validation, documentation, deployment and portfolio | 30–55 h | Reproduction from clean environment, leakage/rights audit, deployment smoke test and measured-only portfolio claims. |

Dependencies: 1 → 2 → 3; 1 → 4; 2 → 5 → 6/7; 6/7 → 8; all selected deliverables → 9. Phase 4 may proceed after 1 but remains below the pace/strategy MVP. Phase 6 can start with local artifact conventions before a server is required. Phase boundaries may be revised after review; do not treat all later scope as approved.
