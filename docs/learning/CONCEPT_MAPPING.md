# Academic concept mapping

This is a proposed curriculum map, not a statement that any algorithm has been implemented. **Core** means needed to execute or evaluate the MVP; **experiment** means a justified comparison after the foundation; **optional** means defer unless a concrete question and suitable data emerge. The complete AML syllabus may change this mapping.

| Concept | Application and learning question | Priority |
|---|---|---|
| Univariate, bivariate, multivariate analysis; distributions | Inspect lap times, missingness and relationships by race and compound; distinguish association from causation. | Core |
| Correlation and covariance | Examine redundant features and joint variation; correlation does not establish an intervention effect. | Core |
| Hypothesis tests and statistical significance | Pre-specified paired race-level error comparisons, with uncertainty and multiple-comparison caution. | Experiment |
| Time series, lags and rolling statistics | Past-only pace features and simple forecasts, respecting cutoff and boundaries. | Core |
| Feature engineering, selection and preprocessing | Transform timing and context; fit imputation/encoding/scaling and selection within training folds only. | Core |
| Linear regression | Interpretable next-lap baseline: predicted time = intercept + weighted inputs; compare errors to persistence. | Core |
| Polynomial regression | Test whether a limited nonlinear age relationship improves validation without overfitting. | Experiment |
| Decision tree, random forest, gradient boosting | Nonlinear tabular pace models; compare accuracy, generalisation and cost with the linear baseline. | Experiment |
| XGBoost and LightGBM | Candidate boosted-tree implementations if the study and dependencies warrant them. | Experiment |
| SVM / SVR | Compare margin-based regression on a modest, scaled dataset; assess training cost. | Optional |
| Logistic regression | Only if a well-labelled classification question with deployable cutoff is defined. | Optional |
| Cross-validation and temporal validation | Race-grouped walk-forward model selection, plus untouched future test. Random lap folds leak shared context. | Core |
| Hyperparameter optimisation | Search only within training/validation folds, record budget and all trials; test remains untouched. | Experiment |
| Ensemble learning | Compare trees or combine independently validated forecasts; quantify inference and complexity trade-offs. | Experiment |
| PCA | Inspect low-dimensional telemetry patterns, fit scaling and PCA on training data, avoid treating components as causal. | Experiment |
| K-means and DBSCAN | Explore standardised matched-lap driving patterns and sensitivity to scale and parameters. | Experiment |
| Anomaly detection | Detect deviations from training patterns; synthetic perturbations are a distinct evaluation, not failure labels. | Experiment |
| Quantile regression and uncertainty | Predict conditional quantiles; assess pinball loss, empirical coverage and width on held-out races. | Core |
| Probabilistic modelling and Monte Carlo | Propagate correlated forecast residuals and explicit scenario assumptions through race-time simulations. | Core |
| Optimisation and sensitivity | Compare feasible pit/compound schedules on expected time and risk; test sensitivity to assumptions. | Core |
| Explainability / SHAP | Compare held-out permutation importance and, if useful, SHAP; explain association and feature dependence limitations. | Experiment |
| Ablation, bias and variance | Remove feature groups or alter model complexity; measure error and variation across race splits. | Core |
| Neural networks and MLP | Predict pace from tabular lagged context; compare with the same rows and metrics as classical models. | Experiment |
| Activation functions and XOR | Learn why nonlinearities allow nonlinear decision boundaries; XOR is a learning exercise, not a racing feature. | Experiment |
| Forward propagation and backpropagation | Derive outputs and gradients with chain rule; document tensor shapes and verify gradients on a tiny example. | Experiment |
| Loss functions | Compare MAE/MSE or quantile loss with the goal and effect of outliers; avoid using test feedback. | Core |
| Gradient descent, optimisers and advanced optimisers | Compare SGD and Adam under matched splits and budgets, recording learning rate and seed. | Experiment |
| Initialisation, dropout and weight decay | Controlled studies of convergence and overfitting, varying one question at a time. | Experiment |
| CNN / 1D temporal CNN | Test local telemetry patterns from aligned multichannel windows against simpler summaries. | Optional |
| RNN, LSTM, GRU | Test whether ordered past lap sequences improve forecasts over rolling and tabular models; document input `(batch, sequence, features)`. | Experiment: one sequence model first |
| Temporal Transformer | Test long-range dependencies only if sufficient independent data and a meaningful baseline exist. | Optional |
| Autoencoders | Reconstruction error as an unusual-pattern score; threshold on validation and investigate false positives. | Experiment |
| NLP, embeddings, Transformers / RAG | Retrieve documented results and support evidence-backed explanations after numerical tools exist; retrieval is not proof of truth. | Optional |
| Vision Transformers / computer vision | No justified input dataset or target yet. | Optional |

## Worked intuition: baseline and uncertainty

Suppose three completed laps are 91.0, 90.8 and 91.2 seconds. Persistence predicts 91.2 seconds for the next eligible lap; a three-lap rolling mean predicts `(91.0 + 90.8 + 91.2) / 3 = 91.0` seconds. If the actual next eligible lap is 91.5, absolute errors are 0.3 and 0.5 seconds respectively. These are illustrative numbers, not project results. Both forecasts must use the same cutoff and eligible examples.

An interval such as [90, 93] seconds is useful only if its empirical coverage and width are measured on later held-out races. An 80% nominal interval is not guaranteed to cover 80% of future laps when conditions shift. Calibration and final test must remain separate, and per-race sample counts matter.

## Interview prompts

1. Why would random lap splits give optimistic results, and why is a race the grouping unit?
2. What information exists at the forecast cutoff, and why is final stint length leakage?
3. How do persistence, MAE and RMSE behave when a safety-car lap appears?
4. Why is a tyre-age coefficient not a causal estimate of physical degradation?
5. How do calibration coverage and interval width trade off under distribution shift?
6. What does a reconstruction error actually establish when anomalies have no reliable labels?
7. Why can a model accurately predict observed laps yet fail under a proposed pit strategy?
8. How do tensor shapes, loss, gradients, optimiser and validation relate in an LSTM experiment?

As methods are implemented, add dedicated guides with equations, worked examples, implementation links, advantages, limitations and interview questions. No code references are available yet.
