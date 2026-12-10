"""Frozen historical proxy evaluation. Later races remain reserved."""
import argparse
import hashlib
import json
import math
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_pinball_loss

from apex.eligibility import screen
from apex.forecast import FEATURES, metrics
from apex.neural import MLP, GRUModel, tensors, train_one
from apex.verify import verify


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(path, key, expected):
    if digest(path / "manifest.json") != expected:
        raise ValueError("Changed manifest")
    rows = verify(path)["rows"]
    def read(name):
        return pd.read_parquet(path / f"{name}.parquet") if rows[name] else pd.DataFrame()
    meta = read("sessions").squeeze()
    if meta.session_key != key or meta.session_name != "Race" or bool(meta.is_cancelled):
        raise ValueError("Invalid race")
    data, audit = screen(read("laps"), read("pit"), read("stints"), read("race_control"), key)
    data["circuit"] = meta.circuit_short_name
    return pd.Timestamp(meta.date_start), data, dict(audit, circuit=meta.circuit_short_name)


def fit(frames, cfg):
    # Hold the last available race out of gradient updates for stopping.
    train, stop = pd.concat(frames[:-1]), frames[-1]
    x = train[FEATURES].to_numpy(dtype=np.float32)
    mean, scale = x.mean(0), x.std(0)
    scale[scale == 0] = 1
    bundle = dict(mean=mean, scale=scale, average=float(train.target.mean()),
                  linear=LinearRegression().fit(train[FEATURES], train.target),
                  forest=RandomForestRegressor(n_estimators=120, min_samples_leaf=5,
                                               random_state=42, n_jobs=1).fit(train[FEATURES], train.target),
                  reduced=LinearRegression().fit(train[["last_lap"]], train.target))
    logs = {}
    for name, cls in [("mlp", MLP), ("gru", GRUModel)]:
        torch.manual_seed(cfg["seed"])
        bundle[name], logs[name] = train_one(cls(cfg["hidden_size"]), tensors(train, mean, scale),
                                             tensors(stop, mean, scale), cfg, torch.device("cpu"))
    return bundle, logs


def predict(b, frame):
    x = frame[FEATURES]
    if not np.isfinite(x.to_numpy()).all():
        raise ValueError("Invalid features")
    last = x.last_lap.to_numpy()
    out = dict(persistence=last, rolling=x.rolling3.to_numpy(), mean=np.full(len(x), b["average"]),
               linear=b["linear"].predict(x), forest=b["forest"].predict(x),
               linear_last_only=b["reduced"].predict(x[["last_lap"]]))
    # The neural training helper also builds residual labels. Supply a dummy zero residual.
    a, seq, _ = tensors(x.assign(target=last), b["mean"], b["scale"])
    with torch.no_grad():
        for name in ("mlp", "gru"):
            out[name] = last + b[name].eval()(a, seq).numpy()
    return out


def radius(errors):
    values = np.sort(np.abs(errors))
    rank = math.ceil((len(values) + 1) * .8)
    if rank > len(values) or not np.isfinite(values).all():
        raise ValueError("Insufficient finite calibration errors")
    return float(values[rank - 1])


def summary(frame, r):
    y, p = frame.target, frame.prediction
    return dict(**metrics(y, p), coverage=float(((y-p).abs() <= r).mean()), width=2*r,
                lower_loss=float(mean_pinball_loss(y, p-r, alpha=.1)),
                upper_loss=float(mean_pinball_loss(y, p+r, alpha=.9)))


def run(lock, out):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    cfg = json.loads(lock.read_text())
    keys = sum((cfg[k] for k in ("development", "calibration", "test")), [])
    if len(set(keys)) != len(keys):
        raise ValueError("Repeated race")
    audit, last = {}, None
    def partition(name, minimum):
        nonlocal last
        frames = []
        for key in cfg[name]:
            path, sha = cfg["sources"][str(key)]
            date, data, audit[key] = load(Path(path), key, sha)
            if last is not None and date <= last:
                raise ValueError("Nonchronological race")
            last = date
            if len(data):
                frames.append(data)
        if len(frames) < minimum:
            raise ValueError(f"Insufficient {name} races: {audit}")
        return frames

    dev = partition("development", 7)
    folds, importance = [], []
    for i in range(len(dev)-5, len(dev)):
        b, logs = fit(dev[:i], cfg["training"])
        val = dev[i]
        scores = {k: metrics(val.target, p) for k,p in predict(b, val).items()}
        imp = permutation_importance(b["forest"], val[FEATURES], val.target,
                                     scoring="neg_mean_absolute_error", random_state=42, n_repeats=5)
        importance.append(imp.importances_mean)
        folds.append(dict(validation=int(val.session_key.iloc[0]), stopping=int(dev[i-1].session_key.iloc[0]),
                          fit=[int(f.session_key.iloc[0]) for f in dev[:i-1]], scores=scores, training=logs))
    macro = {k: float(np.mean([f["scores"][k]["mae_seconds"] for f in folds])) for k in scores}
    selected = min(macro, key=macro.get)
    b, training = fit(dev, cfg["training"])
    cal = pd.concat(partition("calibration", 2), ignore_index=True)
    errors = cal.target.to_numpy() - predict(b, cal)[selected]
    r = radius(errors)
    test = pd.concat(partition("test", 3), ignore_index=True)
    predictions = predict(b, test)
    test["prediction"] = predictions[selected]
    test["lower"], test["upper"] = test.prediction-r, test.prediction+r
    def slices(col):
        return {str(k): summary(g,r) for k,g in test.groupby(col)}
    test["seen_circuit_in_fit"] = test.circuit.isin(pd.concat(dev[:-1]).circuit)
    delta = test.assign(delta=(test.prediction-test.target).abs()-(test.last_lap-test.target).abs()).groupby("session_key").delta.mean()
    draws = np.random.default_rng(42).choice(delta.to_numpy(), (10000,len(delta))).mean(1)
    report = dict(scope="Historical screened proxy only. No verified live timing or causal strategy effects.",
                  lock_sha256=digest(lock), code={k:digest(Path(__file__).with_name(k+".py")) for k in
                  ("benchmark","eligibility","forecast","neural","verify")}, audit=audit, folds=folds,
                  forest_permutation_mae_increase=dict(zip(FEATURES,np.mean(importance,axis=0).tolist())),
                  validation_race_mae=macro, selected=selected, training=training,
                  calibration_n=len(cal), radius=r, nominal=.8, test=summary(test,r),
                  contenders={k:metrics(test.target,p) for k,p in predictions.items()},
                  by_race=slices("session_key"), by_compound=slices("compound"), by_seen_circuit=slices("seen_circuit_in_fit"),
                  paired_race_mae_minus_persistence=float(delta.mean()),
                  descriptive_race_bootstrap_95=np.quantile(draws,[.025,.975]).tolist())
    out.mkdir(parents=True)
    joblib.dump(dict(models=b, selected=selected, radius=r),out/"local.joblib")
    report["artifact_sha256"] = digest(out/"local.joblib")
    test.to_parquet(out/"predictions.parquet",index=False)
    (out/"report.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    print(selected, report["test"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lock",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    run(args.lock,args.output)
