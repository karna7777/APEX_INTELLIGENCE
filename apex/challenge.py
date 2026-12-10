"""Second, later historical evaluation. Keep test outcomes out of model selection."""
import argparse
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from threadpoolctl import threadpool_limits

from apex.benchmark import digest, load, radius, summary
from apex.forecast import FEATURES, metrics


def design(frame):
    x = frame[FEATURES].copy()
    m = x[["last_lap", "lag2", "lag3"]].median(axis=1)
    for col in ["last_lap", "lag2", "lag3"]:
        x[col + "_offset"] = x[col] - m
    return x, m.to_numpy()


def fit(frame):
    x, anchor = design(frame)
    forest = RandomForestRegressor(n_estimators=120, min_samples_leaf=5, random_state=42, n_jobs=1)
    boost = HistGradientBoostingRegressor(loss="absolute_error", max_leaf_nodes=15,
        max_iter=150, learning_rate=.06, l2_regularization=1, early_stopping=False, random_state=42)
    return {"forest": forest.fit(frame[FEATURES], frame.target),
            "boost": boost.fit(x, frame.target.to_numpy()-anchor)}


def predict(models, frame, only=None):
    x, anchor = design(frame)
    methods = {"persistence": lambda: x.last_lap.to_numpy(), "median": lambda: anchor,
               "forest": lambda: models["forest"].predict(x[FEATURES]),
               "boost": lambda: anchor + models["boost"].predict(x)}
    return {k: fn() for k,fn in methods.items() if only is None or k == only}


def freeze(path):
    old = json.loads(Path("configs/screened_v1.json").read_text())
    cfg = json.loads(Path("configs/challenge.json").read_text())
    cfg["development"] = old["development"] + old["calibration"] + old["test"]
    cfg["sources"] = old["sources"]
    for key in cfg["sessions"]:
        p, = Path("data/raw/openf1").glob(f"{key}-*")
        cfg["sources"][str(key)] = [str(p), digest(p/"manifest.json")]
    with path.open("x") as f:
        json.dump(cfg, f, indent=2)
        f.write("\n")


def run(lock, out):
    cfg = json.loads(lock.read_text())
    keys = cfg["development"] + cfg["calibration"] + cfg["test"]
    if len(set(keys)) != len(keys) or cfg["sessions"] != cfg["calibration"] + cfg["test"]:
        raise ValueError("Invalid partition membership")
    audit, last = {}, None
    def read(part, minimum):
        nonlocal last
        frames = []
        for key in cfg[part]:
            path, sha = cfg["sources"][str(key)]
            date, frame, info = load(Path(path), key, sha)
            if last is not None and date <= last:
                raise ValueError("Nonchronological race")
            last = date
            audit[key] = dict(info, date=str(date.date()), partition=part)
            if len(frame):
                frames.append(frame)
        if len(frames) < minimum:
            raise ValueError(f"Insufficient {part} evidence")
        return frames

    dev = read("development", 7)
    folds, importance = [], []
    for i in range(len(dev)-5, len(dev)):
        model = fit(pd.concat(dev[:i]))
        v = dev[i]
        scores = {k: metrics(v.target,p) for k,p in predict(model,v).items()}
        folds.append(dict(session=int(v.session_key.iloc[0]), scores=scores))
        importance.append(permutation_importance(model["forest"],v[FEATURES],v.target,
            scoring="neg_mean_absolute_error",random_state=42,n_repeats=3).importances_mean)
    macro = {k:float(np.mean([f["scores"][k]["mae_seconds"] for f in folds])) for k in scores}
    selected = min(macro,key=macro.get)
    model = fit(pd.concat(dev))
    cal = pd.concat(read("calibration",2),ignore_index=True)
    r = radius(cal.target.to_numpy()-predict(model,cal,selected)[selected])
    out.mkdir(parents=True,exist_ok=False)
    joblib.dump(dict(models=model,selected=selected,radius=r),out/"local.joblib")
    test = pd.concat(read("test",4),ignore_index=True)
    predictions = predict(model,test)
    test["prediction"] = predictions[selected]
    test["lower"],test["upper"] = test.prediction-r,test.prediction+r
    test.to_parquet(out/"predictions.parquet",index=False)
    def breakdown(col):
        return {str(k):dict(summary(g,r),baseline=metrics(g.target,g.last_lap)["mae_seconds"])
                for k,g in test.groupby(col,sort=False)}
    by_race = breakdown("session_key")
    delta = [g["mae_seconds"]-g["baseline"] for g in by_race.values()]
    boot = np.random.default_rng(42).choice(delta,(10000,len(delta))).mean(1)
    errors = abs(test.target-test.prediction)
    report = dict(scope="Historical screened next-lap proxy. Live eligibility and timing unverified.",
        lock_sha256=digest(lock),code={k:digest(Path(__file__).with_name(k+".py")) for k in
        ("challenge","benchmark","eligibility","forecast","neural","verify")},
        artifact_sha256=digest(out/"local.joblib"),predictions_sha256=digest(out/"predictions.parquet"),
        audit=audit,folds=folds,validation_race_mae=macro,selected=selected,nominal=.8,
        calibration_n=len(cal),radius=r,test=summary(test,r),by_race=by_race,by_compound=breakdown("compound"),
        paired_bootstrap_95=np.quantile(boot,[.025,.975]).tolist(),
        median_absolute_error=float(errors.median()),within_one_second=float((errors<=1).mean()),
        forest_permutation_mae_increase=dict(zip(FEATURES,np.mean(importance,axis=0).tolist())),
        contenders={k:metrics(test.target,p) for k,p in predictions.items()})
    (out/"report.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    print(selected, report["test"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lock",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--freeze",action="store_true")
    args = parser.parse_args()
    if args.freeze:
        freeze(args.lock)
    with threadpool_limits(limits=1):
        run(args.lock,args.output)
