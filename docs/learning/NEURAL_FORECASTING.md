# MLP and GRU next-lap forecasting

These models are **exploratory all-timed-lap** models. They have not been validated on a fresh test set or on verified green-flag, non-pit laps. The training and validation races are the same as in the earlier classical experiment; the validation set was already inspected, so differences are development observations rather than independent evidence of improvement.

## What enters the network

At the end of lap `t`, an eligible example contains lap number, lap durations `t`, `t−1`, `t−2`, and their mean. The label is the duration of `t+1`. All three previous/current lap numbers and the next lap number must be contiguous and all four durations must be finite and positive. Eligibility is evaluated using the existence of the target, so it excludes some decision points retrospectively. The source's final corrected timing data does not prove when each input was available during the race.

For batch size `B`, the MLP receives a tabular tensor `[B, 5]`. The GRU receives lap durations in chronological order as `[B, 3, 1]` and takes the normalized lap number as an additional `[B, 1]` context input at its final head. All normalization means and standard deviations are fitted on training examples only, then reused for validation. Because interrupted laps contain very large values, these training-only statistics can be strongly affected by outliers. This is a limitation worth investigating on a fresh validation protocol.

## Forward pass

Both models predict a **residual** added to the previous lap time: `predicted_next = last_lap + network_output`. Their last layers start at zero, so an untrained model initially predicts persistence. The MLP passes five standardized inputs through two 32-unit linear layers with ReLU activations and a scalar output. ReLU is `max(0, z)` and lets stacked layers model nonlinear relationships. The GRU consumes the three lap times in order, updating a 32-dimensional hidden state with learned gates. Its final hidden state, concatenated with normalized lap number, feeds a scalar linear head. A GRU's gates help the model decide what history to retain; a sequence of only three laps is a limited test of longer temporal structure.

## Training and validation

The target residual is `actual_next − last_lap`, in seconds. The Smooth L1 loss is `0.5e²` for absolute residual error `|e| < 1` and `|e| − 0.5` otherwise. It is less sensitive to very large errors than squared loss, but it does not make interrupted-lap data equivalent to clean racing. Autograd applies the chain rule backwards through each layer, then Adam updates the weights from mini-batch gradients. Weight decay is set to 0.0001. The seed is fixed at 42, batch size is 256, learning rate is 0.001, and training runs at most 30 epochs. Validation MAE selects the best epoch, with early stopping after five epochs without improvement.

This selection uses validation repeatedly, so validation results are optimistic estimates of a selected checkpoint and cannot replace untouched testing. There is no test-set or interval claim from this experiment. Separate CPU and MPS runs completed, and their saved checkpoints reproduce their validation metrics on CPU within tolerance; a separate small MPS forward/backward smoke test also passed. These results are not a controlled hardware benchmark. [PyTorch's MPS documentation](https://docs.pytorch.org/docs/stable/notes/mps.html) describes backend availability.

## How to inspect and reproduce

Read [the neural experiment report](../research/NEURAL_EXPLORATORY_V1.md) and the implementation in [neural.py](../../apex/neural.py). The saved training histories include training loss, validation loss and validation MAE by epoch. The checkpoint verifier reloads the saved weights on CPU and checks that validation MAE and RMSE match the report. `torch.load(..., weights_only=True)` is used for the locally generated checkpoint; do not load untrusted model files.

Interview questions: Why predict a residual around persistence? Which tensor axis represents time? How do gradients reach a GRU gate? Why fit scaling only on training races? Why does early stopping consume validation information? Why can a small MAE difference on two correlated races be misleading? Why is a random lap split invalid for overlapping sequence windows?
