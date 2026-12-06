"""Exploratory next-lap timing baselines on frozen race-grouped partitions.

This does not certify green-flag or non-pit target eligibility; see the report.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import platform
import time

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from apex.verify import verify

FEATURES = ["lap_number", "last_lap", "lag2", "lag3", "rolling3"]


def make_examples(laps: pd.DataFrame, session: int) -> pd.DataFrame:
    """Make h=1 examples using only the previous three completed lap times.

    This exploratory population includes timed pit and neutralised laps because
    final source records do not reliably prove green-flag, non-pit eligibility.
    """
    columns = {"session_key", "driver_number", "lap_number", "lap_duration"}
    if missing := columns - set(laps):
        raise ValueError(f"Missing lap columns: {sorted(missing)}")
    frame = laps.copy()
    if frame.empty or not frame.session_key.eq(session).all() or frame[["driver_number", "lap_number"]].isna().any().any():
        raise ValueError("Empty, mixed-session, or missing-key laps")
    if frame.duplicated(["driver_number", "lap_number"]).any():
        raise ValueError("Duplicate driver/lap key")
    frame["lap_number"] = pd.to_numeric(frame.lap_number, errors="raise")
    frame["lap_duration"] = pd.to_numeric(frame.lap_duration, errors="coerce")
    if not np.isfinite(frame.lap_number).all() or (frame.lap_number <= 0).any() or (frame.lap_number % 1 != 0).any():
        raise ValueError("Invalid lap number")
    frame = frame.sort_values(["driver_number", "lap_number"]).copy()
    g = frame.groupby("driver_number", sort=False)
    frame["last_lap"] = frame.lap_duration
    frame["lag2"] = g.lap_duration.shift(1)
    frame["lag3"] = g.lap_duration.shift(2)
    frame["prev_number"] = g.lap_number.shift(1)
    frame["prev2_number"] = g.lap_number.shift(2)
    frame["next_number"] = g.lap_number.shift(-1)
    frame["target"] = g.lap_duration.shift(-1)
    frame["rolling3"] = frame[["last_lap", "lag2", "lag3"]].mean(axis=1, skipna=False)
    contiguous = ((frame.prev_number == frame.lap_number - 1) & (frame.prev2_number == frame.lap_number - 2)
                  & (frame.next_number == frame.lap_number + 1))
    valid = contiguous & frame[FEATURES + ["target"]].notna().all(axis=1)
    valid &= (frame[["last_lap", "lag2", "lag3", "target"]] > 0).all(axis=1)
    valid &= np.isfinite(frame[FEATURES + ["target"]]).all(axis=1)
    return frame.loc[valid, ["session_key", "driver_number", *FEATURES, "target"]].reset_index(drop=True)


def validate_split(config: dict) -> None:
    names = ["train", "validation", "calibration", "test"]
    splits = config["splits"]
    if set(splits) != set(names) or any(not splits[name] for name in names):
        raise ValueError("Four nonempty race splits are required")
    ids = [session for name in names for session in splits[name]]
    if len(ids) != len(set(ids)):
        raise ValueError("A race occurs in more than one split")


def metrics(y: np.ndarray, p: np.ndarray) -> dict:
    return {"n": len(y), "mae_seconds": float(mean_absolute_error(y, p)),
            "rmse_seconds": float(math.sqrt(mean_squared_error(y, p)))}


def run(config_path: Path, destination: Path) -> None:
    if destination.exists():
        raise FileExistsError("Refusing to overwrite an experiment")
    config = json.loads(config_path.read_text())
    validate_split(config)
    parts: dict[str, pd.DataFrame] = {}
    dates: dict[str, list[pd.Timestamp]] = {}
    manifests = {}
    eligibility = {}
    for partition, sessions in config["splits"].items():
        frames = []
        dates[partition] = []
        for session in sessions:
            path = Path(config["snapshots"][str(session)])
            verify(path)
            manifest_bytes = (path / "manifest.json").read_bytes()
            manifest = json.loads(manifest_bytes)
            if manifest["session_key"] != session:
                raise ValueError("Session and snapshot mismatch")
            manifests[str(session)] = hashlib.sha256(manifest_bytes).hexdigest()
            if manifests[str(session)] != config["manifest_sha256"][str(session)]:
                raise ValueError("Snapshot manifest differs from frozen experiment config")
            metadata = pd.read_parquet(path / "sessions.parquet").iloc[0]
            dates[partition].append(pd.Timestamp(metadata.date_start))
            laps = pd.read_parquet(path / "laps.parquet")
            data = make_examples(laps, session)
            if data.empty:
                raise ValueError(f"No eligible examples for session {session}")
            eligibility[str(session)] = {"source_lap_rows": len(laps), "examples": len(data),
                                         "excluded_cutoff_rows": len(laps) - len(data)}
            frames.append(data)
        parts[partition] = pd.concat(frames, ignore_index=True)
    order = ["train", "validation", "calibration", "test"]
    if any(max(dates[a]) >= min(dates[b]) for a, b in zip(order, order[1:])):
        raise ValueError("Partitions are not strictly chronological by race")
    train, val, cal, test = (parts[name] for name in order)
    models = {"linear": make_pipeline(StandardScaler(), LinearRegression()),
              "random_forest": RandomForestRegressor(n_estimators=120, min_samples_leaf=5, random_state=42, n_jobs=1)}
    scores = {}
    durations = {}
    for name, model in models.items():
        start = time.perf_counter()
        model.fit(train[FEATURES], train.target)
        durations[name] = time.perf_counter() - start
        scores[name] = metrics(val.target, model.predict(val[FEATURES]))
    scores["persistence"] = metrics(val.target, val.last_lap)
    scores["rolling3"] = metrics(val.target, val.rolling3)
    average = float(train.target.mean())
    scores["training_mean"] = metrics(val.target, np.repeat(average, len(val)))
    ablation = make_pipeline(StandardScaler(), LinearRegression())
    ablation.fit(train[["last_lap"]], train.target)
    ablation_score = metrics(val.target, ablation.predict(val[["last_lap"]]))
    # Selection uses validation alone. Baselines remain eligible for selection.
    selected = min(scores, key=lambda name: scores[name]["mae_seconds"])
    def predict(name: str, data: pd.DataFrame) -> np.ndarray:
        if name == "persistence": return data.last_lap.to_numpy()
        if name == "rolling3": return data.rolling3.to_numpy()
        if name == "training_mean": return np.repeat(average, len(data))
        return models[name].predict(data[FEATURES])
    errors = np.sort(np.abs(cal.target.to_numpy() - predict(selected, cal)))
    rank = min(len(errors), math.ceil((len(errors) + 1) * 0.8))
    radius = float(errors[rank - 1])
    prediction = predict(selected, test)
    residual = np.abs(test.target.to_numpy() - prediction)
    test_metrics = metrics(test.target, prediction)
    test_metrics.update({"nominal_interval": 0.8, "empirical_coverage": float((residual <= radius).mean()),
                         "interval_width_seconds": 2 * radius})
    per_race = {str(int(key)): metrics(group.target, prediction[group.index.to_numpy()])
                for key, group in test.groupby("session_key", sort=True)}
    result = {"scope": "Exploratory all-timed-laps; pit and neutralised laps are not excluded",
              "created_at_utc": datetime.now(timezone.utc).isoformat(),
              "config_sha256": hashlib.sha256(config_path.read_bytes()).hexdigest(), "source_manifests": manifests,
              "code_sha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), "eligibility": eligibility,
              "features": FEATURES, "counts": {name: {"examples": len(parts[name]), "races": len(config["splits"][name])} for name in order},
              "validation": scores, "selected_on_validation": selected, "calibration_absolute_radius_seconds": radius,
              "validation_ablation_linear_last_lap_only": ablation_score,
              "test_selected": test_metrics, "test_per_race": per_race,
              "test_persistence": metrics(test.target, test.last_lap), "test_rolling3": metrics(test.target, test.rolling3),
              "training_seconds": durations, "python": platform.python_version(), "sklearn": sklearn.__version__,
              "limitations": ["Target population not restricted to green/non-pit laps", "Final source records may contain revisions unavailable at forecast time", "Calibration laps are dependent and races are few; coverage is not guaranteed", "No deep-learning comparison", "No model selection using test data"]}
    destination.mkdir(parents=True)
    (destination / "report.json").write_text(json.dumps(result, indent=2, sort_keys=True) + "\n")
    test.assign(prediction=prediction, lower=prediction-radius, upper=prediction+radius).to_parquet(destination / "test_predictions.parquet", index=False)
    joblib.dump({"selected": selected, "models": models, "training_mean": average, "features": FEATURES, "radius": radius}, destination / "models.joblib")
    print(json.dumps(result, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    run(args.config, args.output)


if __name__ == "__main__":
    main()
