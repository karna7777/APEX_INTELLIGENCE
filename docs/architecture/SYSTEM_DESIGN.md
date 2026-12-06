# System design

## Boundary and flow

```text
FastF1 [OpenF1 / Jolpica optional]
  -> cached ingestion -> immutable raw snapshot + manifest
  -> validation/quarantine -> interim canonical Parquet
  -> point-in-time features + split manifest -> versioned dataset
  -> offline training -> evaluation + calibration -> model artifact and report
  -> inference -> conditional strategy simulation -> API -> research workstation
                                                        -> grounded assistant (later)
```

Training is a CLI process independent of server and client. The API loads explicitly selected, validated artifacts; it never trains on a request. Separate execution environments are not initially needed. Users see artifact, dataset, split and assumption identifiers with every result. Missing artifacts produce explicit unavailable states.

## Proposed layout

```text
apex/ingestion/  validation/  preprocessing/  features/
apex/models/  evaluation/  inference/  simulation/
apps/api/  apps/web/  configs/  scripts/  tests/
data/{raw,interim,processed,features}/  experiments/  notebooks/
docs/{architecture,research,learning,decisions}/
```

Create directories as needed, not empty scaffolding now. Notebooks explore; reusable logic belongs in tested modules. Keep large datasets, caches, model binaries and secrets out of Git. Persist provenance manifests, small approved fixtures and config in version control. DVC or remote storage is deferred until actual artifact collaboration warrants it. Dataset snapshot identifiers hash a canonical manifest including source, query, retrieval time, source/library version, schema and file checksums; immutability and schema-version migration are required. Store failed records and quality reports separately, not silently delete them.

## Data contracts

Natural keys must be checked rather than assumed: event/session identity plus driver number and lap number for laps; session, driver and timestamp plus source sequence if necessary for telemetry. Canonical schemas include source IDs, season, circuit, session type, units, UTC event time, observed/available time when known, ingestion time, nullable values and quality flags. Record provenance for every field. Stints and weather are separate tables with effective timestamps; never infer historical availability from a final record. Timestamps may be approximate or corrected, so retain originals and define tie and tolerance rules. Observed values, derived features, estimates and simulation assumptions are separately labelled.

Raw retains source payload/exports where permitted; interim normalises types and keys; processed applies audited eligibility and quality flags; features contain versioned examples and prediction cutoffs. Use Parquet for columnar storage and DuckDB for local analytical SQL over it; avoid a server database until concurrent application state demands one. Pandas is sufficient initially; Polars is optional if measured workloads justify it. Source cache is not the research dataset.

## Training and serving

Configs specify dataset snapshot, race split, eligibility, feature version, seed, model and hyperparameters. Pipeline fits imputers/encoders/scalers only within training folds, records code revision, dependency lock, metrics and model checksum. Validation chooses model and hyperparameters; a disjoint chronologically later calibration set calibrates intervals; the final test is evaluated once after freezing choices. Race-grouped folds prevent related drivers and windows crossing splits. An experiment record can initially be structured files; add MLflow only if it improves comparison and recovery.

Candidate tools: Python, FastF1, pandas, PyArrow, scikit-learn, DuckDB and pytest for the foundation; PyTorch for neural comparisons with CPU/MPS device selection; FastAPI/Pydantic for typed contracts; React/Next.js, TypeScript and a suitable chart library for actual data. Pin compatible versions after testing on the target Mac, including native wheels and MPS operations. Do not add XGBoost, LightGBM, SHAP, Optuna, MLflow or frontend packages until their corresponding experiment or application needs them.

## Deployment and operations

First run locally with documented commands and reproducible environment. Later package API and frontend separately in containers if deployment is warranted; CPU inference is the portable default. No public service until data and trademark rights, artifact provenance, access controls and resource limits are reviewed. No API keys in source; structured logs exclude secrets. CI uses small deterministic fixtures, not live upstream APIs, with opt-in integration checks. Versioned endpoints return provenance, cutoff, units, assumptions and explicit errors; validate input and prevent path traversal when selecting artifacts. Back up local manifests and data separately.

## Key decisions and gates

| Decision | Reason | Revisit when |
|---|---|---|
| Modular monolith | Low operational overhead and testable boundaries | Measured scale or independent deployment requires services |
| Whole-race splits | Shared conditions make random lap splits optimistic | A distinct deployment question justifies another protocol |
| Local artifacts first | Reproducibility without a server | Experiment volume makes tracking difficult |
| No LLM in core inference | Numerical results must derive from models and data | Evidence-backed tools are stable |
