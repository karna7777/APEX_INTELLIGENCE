# Exploratory MLP and GRU — validation report

Run 6 December 2026 using [training configuration](../../configs/phase3_exploratory.json) and code at commit `112eff1`. The experiment reuses the Phase 2 v1 training and validation races and exactly the same example construction: 10,154 training examples from nine races and 2,106 validation examples from two later races. It **does not use a fresh test set**. Earlier validation and test results were already inspected before designing these models, and the validation set was repeatedly used for early stopping; results cannot establish out-of-sample superiority or final model performance.

The target is the next timed lap, including pit, neutralised and interrupted laps. Historical final values do not establish point-in-time availability. This is not the planned clean-pace benchmark and neither Phase 2 nor Phase 3 is complete. See [the Phase 2 report](EXPLORATORY_FORECAST_V1.md) and [pit/stint audit](../data/PIT_STINT_AUDIT.md).

## Model setup

Both neural models predict a residual around persistence and start with zero residual. The MLP accepts five features; the GRU takes three chronological lap durations plus lap number at its output head. Training-only mean and standard deviation normalize inputs. The loss is Smooth L1 on residual seconds; Adam uses learning rate 0.001 and weight decay 0.0001. Seed 42, batch size 256, up to 30 epochs, early stopping patience five. The GRU and MLP each use hidden size 32. Classical linear and forest models in the earlier study used different losses and prediction parameterizations, so the comparison is a development-system comparison, not an isolated architecture ablation. Details and tensor dimensions are in the [learning guide](../learning/NEURAL_FORECASTING.md).

| Method | Validation MAE (s) | Validation RMSE (s) | Best epoch |
|---|---:|---:|---:|
| Persistence | 1.8409 | 5.6156 | — |
| MLP residual | 1.7675 | 5.2103 | 9 |
| GRU residual | 1.8252 | 5.5678 | 8 |

On the two validation races, MLP MAE was 1.7210 s (Monza, 948 examples) and 1.8056 s (Mexico City, 1,158 examples); persistence was 1.7462 s and 1.9184 s respectively. The modest pooled difference is measured on only two correlated-race groups and a repeatedly used validation set. It is not a resume claim or a guarantee of improvement on future races. No test metrics, interval calibration, significance claim or production model selection is made.

## Verification and hardware

The CPU run used PyTorch 2.15.0 and Python 3.12.13 on Apple Silicon. The MPS backend was unavailable inside the sandbox but available outside it; both architectures passed a forward/backward smoke test and the full exploratory run also completed on MPS. CPU versus MPS validation metrics matched to within the checkpoint verifier's `1e-5` tolerance. Each saved checkpoint was reloaded on CPU and reproduced its own validation MAE and RMSE. This checks artifact consistency, not generalisation or source truth.

CPU training took approximately 0.84 s (MLP) and 1.20 s (GRU); MPS took approximately 4.58 s and 3.47 s respectively for these small runs. These single timings are not a controlled hardware benchmark. [CPU training history](../../experiments/phase3-exploratory-v1/cpu-report.json) and [MPS training history](../../experiments/phase3-exploratory-v1/mps-report.json) contain epoch losses and configuration/code hashes. Weights are local and excluded from Git. CPU weights SHA-256: `c6df5a4d35b799927be78eae93fc4a8bbc25f7eafc50431a791a9da86211f327`; MPS weights SHA-256: `dc48984b0501f2d03c0b707973bbfbc1a70bb97d95f0c93df449ae92083c13ba`.

Reproduce with `.venv/bin/python -m apex.neural configs/phase3_exploratory.json --output data/experiments/NEW_DIRECTORY --device cpu`, then `.venv/bin/python -m apex.verify_neural configs/phase3_exploratory.json data/experiments/NEW_DIRECTORY`. Exact local snapshots and the recorded Python environment are required. The runner refuses to overwrite existing results. `--device mps` requires an available MPS backend. `OMP_NUM_THREADS=1` was used for these runs.

## Remaining gates

The Phase 2 clean-lap and point-in-time audits remain unresolved. The previous test races are consumed. Two unauthenticated requests for OpenF1's 2026 race-session inventory returned HTTP 401 on 6 December 2026; the responses alone do not establish the cause or a permanent restriction. An [OpenF1 maintainer](https://github.com/br-g/openf1/discussions/328) has described temporary historical-query restrictions during live sessions, but that explanation has not been verified for these requests. Retry later or investigate another authorised source before designating a genuinely later holdout. Complete clean eligibility, grouped temporal validation, independent test evaluation, uncertainty and documented ablations before marking Phase 3 complete.
