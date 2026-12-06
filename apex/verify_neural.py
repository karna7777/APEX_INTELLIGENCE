"""Reload an exploratory neural run and reproduce its validation scores on CPU."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch

from apex.forecast import metrics
from apex.neural import GRUModel, MLP, load_partition, tensors


def verify(config_path: Path, output: Path) -> dict:
    config_raw = config_path.read_bytes()
    config = json.loads(config_raw)
    report = json.loads((output / "report.json").read_text())
    if hashlib.sha256(config_raw).hexdigest() != report["config_sha256"]:
        raise ValueError("Experiment config does not match report")
    if set(config["splits"]) != {"train", "validation"}:
        raise ValueError("Verifier accepts development partitions only")
    frame, _ = load_partition(config, "validation")
    mean = np.array(report["feature_mean"], dtype=np.float32)
    scale = np.array(report["feature_scale"], dtype=np.float32)
    x, seq, _ = tensors(frame, mean, scale)
    weights_path = output / "weights.pt"
    states = torch.load(weights_path, map_location="cpu", weights_only=True)
    actual = {}
    for name, constructor in (("mlp", MLP), ("gru", GRUModel)):
        model = constructor(config["hidden_size"])
        model.load_state_dict(states[name])
        model.eval()
        with torch.no_grad():
            predicted = frame.last_lap.to_numpy() + model(x, seq).numpy()
        score = metrics(frame.target, predicted)
        expected = report["models"][name]["validation"]
        if score["n"] != expected["n"] or not all(np.isclose(score[key], expected[key], rtol=1e-5, atol=1e-5) for key in ("mae_seconds", "rmse_seconds")):
            raise ValueError(f"Saved {name} checkpoint does not reproduce validation metrics")
        actual[name] = score
    return {"weights_sha256": hashlib.sha256(weights_path.read_bytes()).hexdigest(), "validation": actual}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("experiment", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.config, args.experiment), indent=2))


if __name__ == "__main__":
    main()
