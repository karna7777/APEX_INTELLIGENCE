"""Exploratory MLP and GRU next-lap residual models, validation only."""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import platform
from pathlib import Path
import time

import numpy as np
import pandas as pd
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset

from apex.forecast import FEATURES, make_examples, metrics
from apex.verify import verify


class MLP(nn.Module):
    def __init__(self, hidden: int):
        super().__init__()
        self.layers = nn.Sequential(nn.Linear(len(FEATURES), hidden), nn.ReLU(),
                                    nn.Linear(hidden, hidden), nn.ReLU(), nn.Linear(hidden, 1))
        nn.init.zeros_(self.layers[-1].weight)
        nn.init.zeros_(self.layers[-1].bias)

    def forward(self, features: torch.Tensor, sequence: torch.Tensor) -> torch.Tensor:
        return self.layers(features).squeeze(-1)


class GRUModel(nn.Module):
    def __init__(self, hidden: int):
        super().__init__()
        self.gru = nn.GRU(input_size=1, hidden_size=hidden, batch_first=True)
        self.head = nn.Linear(hidden + 1, 1)
        nn.init.zeros_(self.head.weight)
        nn.init.zeros_(self.head.bias)

    def forward(self, features: torch.Tensor, sequence: torch.Tensor) -> torch.Tensor:
        _, hidden = self.gru(sequence)
        return self.head(torch.cat((hidden[-1], features[:, :1]), dim=1)).squeeze(-1)


def load_partition(config: dict, name: str) -> tuple[pd.DataFrame, list[pd.Timestamp]]:
    frames, dates = [], []
    for session in config["splits"][name]:
        path = Path(config["snapshots"][str(session)])
        verify(path)
        raw = (path / "manifest.json").read_bytes()
        if hashlib.sha256(raw).hexdigest() != config["manifest_sha256"][str(session)]:
            raise ValueError("Snapshot manifest mismatch")
        if json.loads(raw)["session_key"] != session:
            raise ValueError("Session mismatch")
        dates.append(pd.Timestamp(pd.read_parquet(path / "sessions.parquet").iloc[0].date_start))
        frame = make_examples(pd.read_parquet(path / "laps.parquet"), session)
        if frame.empty:
            raise ValueError(f"No examples for session {session}")
        frames.append(frame)
    return pd.concat(frames, ignore_index=True), dates


def tensors(frame: pd.DataFrame, mean: np.ndarray, scale: np.ndarray) -> tuple[torch.Tensor, ...]:
    x = frame[FEATURES].to_numpy(dtype=np.float32)
    norm = (x - mean) / scale
    seq = ((frame[["lag3", "lag2", "last_lap"]].to_numpy(dtype=np.float32) - mean[1]) / scale[1])[:, :, None]
    residual = (frame.target - frame.last_lap).to_numpy(dtype=np.float32)
    return torch.from_numpy(norm), torch.from_numpy(seq), torch.from_numpy(residual)


def train_one(model: nn.Module, train: tuple[torch.Tensor, ...], validation: tuple[torch.Tensor, ...],
              config: dict, device: torch.device) -> tuple[nn.Module, dict]:
    model = model.to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=config["learning_rate"], weight_decay=config["weight_decay"])
    criterion = nn.SmoothL1Loss()
    rng = torch.Generator().manual_seed(config["seed"])
    loader = DataLoader(TensorDataset(*train), batch_size=config["batch_size"], shuffle=True, generator=rng)
    vx, vs, vy = (item.to(device) for item in validation)
    best, best_loss, best_epoch, stale, history = None, float("inf"), 0, 0, []
    start = time.perf_counter()
    for epoch in range(1, config["epochs"] + 1):
        model.train()
        total, count = 0., 0
        for x, seq, y in loader:
            x, seq, y = x.to(device), seq.to(device), y.to(device)
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(x, seq), y)
            loss.backward()
            optimizer.step()
            total += float(loss.detach().cpu()) * len(y)
            count += len(y)
        model.eval()
        with torch.no_grad():
            pred = model(vx, vs)
            val_loss = float(criterion(pred, vy).cpu())
            val_mae = float(torch.mean(torch.abs(pred - vy)).cpu())
        history.append({"epoch": epoch, "train_smooth_l1": total / count, "validation_smooth_l1": val_loss, "validation_mae": val_mae})
        if val_mae < best_loss:
            best_loss, best_epoch, stale = val_mae, epoch, 0
            best = copy.deepcopy(model.state_dict())
        else:
            stale += 1
            if stale >= config["patience"]:
                break
    if device.type == "mps":
        torch.mps.synchronize()
    elapsed = time.perf_counter() - start
    if best is None:
        raise RuntimeError("No finite validation result")
    model.load_state_dict(best)
    return model, {"best_epoch": best_epoch, "training_seconds": elapsed, "history": history}


def run(config_path: Path, output: Path, device_name: str) -> None:
    if output.exists():
        raise FileExistsError("Refusing to overwrite an experiment")
    config = json.loads(config_path.read_text())
    if set(config["splits"]) != {"train", "validation"}:
        raise ValueError("This development workflow only accepts train and validation")
    if not config["splits"]["train"] or not config["splits"]["validation"] or set(config["splits"]["train"]) & set(config["splits"]["validation"]):
        raise ValueError("Race partitions must be nonempty and disjoint")
    if device_name == "mps" and not torch.backends.mps.is_available():
        raise RuntimeError("MPS unavailable; use --device cpu")
    device = torch.device(device_name)
    torch.manual_seed(config["seed"])
    np.random.seed(config["seed"])
    train, train_dates = load_partition(config, "train")
    validation, val_dates = load_partition(config, "validation")
    if max(train_dates) >= min(val_dates):
        raise ValueError("Training races must precede validation races")
    x = train[FEATURES].to_numpy(dtype=np.float32)
    mean = x.mean(axis=0)
    scale = x.std(axis=0)
    scale[scale == 0] = 1
    tr, val = tensors(train, mean, scale), tensors(validation, mean, scale)
    models = {"mlp": MLP, "gru": GRUModel}
    results, states = {}, {}
    for name, constructor in models.items():
        torch.manual_seed(config["seed"])
        model, details = train_one(constructor(config["hidden_size"]), tr, val, config, device)
        model.eval()
        with torch.no_grad():
            residual = model(val[0].to(device), val[1].to(device)).cpu().numpy()
        prediction = validation.last_lap.to_numpy() + residual
        details["validation"] = metrics(validation.target, prediction)
        details["parameter_count"] = sum(parameter.numel() for parameter in model.parameters())
        results[name] = details
        states[name] = {key: value.cpu() for key, value in model.state_dict().items()}
    result = {"scope": "Exploratory all-timed-lap train/validation only; no fresh test evaluation",
              "config_sha256": hashlib.sha256(config_path.read_bytes()).hexdigest(),
              "code_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              "torch": torch.__version__, "python": platform.python_version(), "device": str(device),
              "train_examples": len(train), "validation_examples": len(validation),
              "persistence_validation": metrics(validation.target, validation.last_lap),
              "models": results, "feature_mean": mean.tolist(), "feature_scale": scale.tolist(),
              "limitations": ["No green-flag or non-pit validation", "Race-correlated examples", "Prior validation and earlier test were inspected", "No untouched final test or uncertainty evaluation", "Retrospective source availability unverified"]}
    output.mkdir(parents=True)
    torch.save(states, output / "weights.pt")
    (output / "report.json").write_text(json.dumps(result, indent=2, sort_keys=True) + "\n")
    print(json.dumps(result, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--device", choices=["cpu", "mps"], default="cpu")
    args = parser.parse_args()
    run(args.config, args.output, args.device)


if __name__ == "__main__":
    main()
