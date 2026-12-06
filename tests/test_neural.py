import numpy as np
import pandas as pd
import pytest
import torch

from apex.forecast import FEATURES
from apex.neural import GRUModel, MLP, tensors, train_one


@pytest.mark.parametrize("model_class", [MLP, GRUModel])
def test_models_have_residual_shape_and_backpropagate(model_class):
    model = model_class(8)
    x = torch.randn(4, len(FEATURES))
    seq = torch.randn(4, 3, 1)
    output = model(x, seq)
    assert output.shape == (4,)
    assert torch.equal(output, torch.zeros(4))  # starts at persistence
    torch.nn.functional.smooth_l1_loss(output, torch.ones(4)).backward()
    assert any(p.grad is not None and torch.any(p.grad != 0) for p in model.parameters())


def test_train_scaling_and_sequence_order():
    frame = pd.DataFrame({"lap_number": [4, 5], "last_lap": [92., 93.], "lag2": [91., 92.],
                          "lag3": [90., 91.], "rolling3": [91., 92.], "target": [93., 94.]})
    x, seq, residual = tensors(frame, np.zeros(5, dtype=np.float32), np.ones(5, dtype=np.float32))
    assert seq.shape == (2, 3, 1)
    assert seq[0, :, 0].tolist() == [90., 91., 92.]
    assert residual.tolist() == [1., 1.]
    config = {"learning_rate": 0.001, "weight_decay": 0., "seed": 42, "batch_size": 2, "epochs": 2, "patience": 2}
    _, report = train_one(MLP(8), (x, seq, residual), (x, seq, residual), config, torch.device("cpu"))
    assert 1 <= report["best_epoch"] <= 2
    assert len(report["history"]) == 2
