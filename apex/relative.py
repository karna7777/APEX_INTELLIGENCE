"""Final historical protocol. Learn changes without absolute circuit pace."""
import argparse
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance
from threadpoolctl import threadpool_limits

from apex.benchmark import digest, load, radius, summary
from apex.forecast import metrics


def design(f):
    return pd.DataFrame(dict(lap=f.lap_number, latest_change=f.last_lap-f.lag2,
        previous_change=f.lag2-f.lag3, two_lap_change=f.last_lap-f.lag3)).round(6)


def fit(f):
    model = HistGradientBoostingRegressor(loss="absolute_error", max_leaf_nodes=15,
        max_iter=150, learning_rate=.06, l2_regularization=1, early_stopping=False, random_state=42)
    return model.fit(design(f), f.target-f.last_lap)


def predict(model, frame, only=None):
    last = frame.last_lap.to_numpy()
    change = model.predict(design(frame))
    result = dict(persistence=last, median=frame[["last_lap","lag2","lag3"]].median(axis=1).to_numpy(),
                  relative=last+change, blend=last+.5*change)
    return result if only is None else {only:result[only]}


def freeze(path):
    old = json.loads(Path("configs/screened_v2.json").read_text())
    cfg = json.loads(Path("configs/relative.json").read_text())
    cfg["development"] = old["development"]+old["calibration"]+old["test"]
    cfg["sources"] = old["sources"]
    for key in cfg["sessions"]:
        p, = Path("data/raw/openf1").glob(f"{key}-*")
        cfg["sources"][str(key)] = [str(p),digest(p/"manifest.json")]
    with path.open("x") as f:
        json.dump(cfg,f,indent=2)
        f.write("\n")


def run(lock,out):
    cfg = json.loads(lock.read_text())
    keys = cfg["development"]+cfg["calibration"]+cfg["test"]
    if len(set(keys))!=len(keys) or cfg["sessions"]!=cfg["calibration"]+cfg["test"]:
        raise ValueError("Overlapping or inconsistent race assignment")
    audit, last = {}, None
    def read(part,minimum):
        nonlocal last
        frames = []
        for key in cfg[part]:
            path,sha = cfg["sources"][str(key)]
            date,f,info = load(Path(path),key,sha)
            if last is not None and date<=last:
                raise ValueError("Nonchronological race")
            last = date
            audit[key] = dict(info,date=str(date.date()),partition=part)
            if len(f):
                frames.append(f)
        if len(frames)<minimum:
            raise ValueError(f"Insufficient {part} races")
        return frames

    dev = read("development",8)
    folds, importance = [], []
    for i in range(len(dev)-6,len(dev)):
        model = fit(pd.concat(dev[:i]))
        v = dev[i]
        scores = {k:metrics(v.target,p) for k,p in predict(model,v).items()}
        folds.append(dict(session=int(v.session_key.iloc[0]),scores=scores))
        importance.append(permutation_importance(model,design(v),v.target-v.last_lap,
            scoring="neg_mean_absolute_error",random_state=42,n_repeats=5).importances_mean)
    macro = {k:float(np.mean([f["scores"][k]["mae_seconds"] for f in folds])) for k in scores}
    selected = min(macro,key=macro.get)
    model = fit(pd.concat(dev))
    cal = pd.concat(read("calibration",2),ignore_index=True)
    r = radius(cal.target.to_numpy()-predict(model,cal)[selected])
    out.mkdir(parents=True,exist_ok=False)
    joblib.dump(dict(models=model,selected=selected,radius=r),out/"local.joblib")
    test = pd.concat(read("test",3),ignore_index=True)
    predictions = predict(model,test)
    test["prediction"] = predictions[selected]
    test["lower"],test["upper"] = test.prediction-r,test.prediction+r
    test.to_parquet(out/"predictions.parquet",index=False)
    def breakdown(col):
        return {str(k):dict(summary(g,r),baseline=metrics(g.target,g.last_lap)["mae_seconds"])
                for k,g in test.groupby(col,sort=False)}
    races = breakdown("session_key")
    delta = [g["mae_seconds"]-g["baseline"] for g in races.values()]
    boot = np.random.default_rng(42).choice(delta,(10000,len(delta))).mean(1)
    errors = abs(test.target-test.prediction)
    report = dict(scope="Retrospective screened next-lap estimate. Live timing unverified.",
        lock_sha256=digest(lock),code={k:digest(Path(__file__).with_name(k+".py")) for k in
        ("relative","benchmark","eligibility","forecast","neural","verify")},
        artifact_sha256=digest(out/"local.joblib"),predictions_sha256=digest(out/"predictions.parquet"),
        audit=audit,folds=folds,validation_race_mae=macro,selected=selected,nominal=.8,
        calibration_n=len(cal),radius=r,test=summary(test,r),by_race=races,by_compound=breakdown("compound"),
        paired_bootstrap_95=np.quantile(boot,[.025,.975]).tolist(),
        median_absolute_error=float(errors.median()),within_one_second=float((errors<=1).mean()),
        permutation_mae_increase=dict(zip(design(test).columns,np.mean(importance,axis=0).tolist())),
        contenders={k:metrics(test.target,p) for k,p in predictions.items()})
    (out/"report.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    print(selected,report["test"])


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
