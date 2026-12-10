"""Descriptive telemetry windows and synthetic sensor stress test."""
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.cluster import KMeans
from sklearn.metrics import average_precision_score
from sklearn.preprocessing import RobustScaler
from torch import nn

COLUMNS = ["speed", "speed_step", "throttle", "braking", "rpm", "gear"]


def features(f, start):
    f = f.copy()
    f["t"] = (pd.to_datetime(f.date, format="ISO8601", utc=True)-pd.Timestamp(start)).dt.total_seconds()
    f = f.sort_values("t")
    if f.t.duplicated().any() or not f.t.between(0,300,inclusive="left").all():
        raise ValueError("Invalid telemetry timestamps")
    rows = []
    for i,g in f.groupby(f.t.floordiv(5)):
        if len(g)<12 or g.t.diff().max()>1 or g.t.max()-g.t.min()<3.5:
            continue
        if g[["speed","throttle","brake","rpm","n_gear"]].isna().any().any():
            continue
        rows.append([int(i),g.speed.mean(),g.speed.diff().abs().max(),g.throttle.mean(),
                     g.brake.gt(0).mean(),g.rpm.mean(),g.n_gear.mean()])
    return pd.DataFrame(rows,columns=["window",*COLUMNS])


def run():
    torch.set_num_threads(1)
    torch.manual_seed(42)
    keys = json.loads(Path("configs/screened_v1.json").read_text())["development"][:6]
    frames, sources = [], {}
    for key in keys:
        starts = set()
        for driver in (1,11):
            matches = []
            for path in Path("data/raw/openf1_telemetry").glob(f"{key}-{driver}-*/manifest.json"):
                m = json.loads(path.read_text())
                q = m["request_parameters"]
                if (pd.Timestamp(q["date<"])-pd.Timestamp(q["date>"])).total_seconds()==300:
                    matches.append((path,m,q))
            (path,m,q), = matches
            starts.add(q["date>"])
            raw = path.parent/"car_data.parquet"
            if hashlib.sha256(raw.read_bytes()).hexdigest()!=m["files_sha256"][raw.name]:
                raise ValueError("Telemetry checksum mismatch")
            sources[str(path)] = hashlib.sha256(path.read_bytes()).hexdigest()
            frames.append(features(pd.read_parquet(raw),q["date>"]).assign(session=key,driver=driver))
        if len(starts)!=1:
            raise ValueError("Driver windows do not match")
    data = pd.concat(frames,ignore_index=True)
    train = data.session.isin(keys[:3])
    val = data.session.eq(keys[3])
    test = data.session.isin(keys[4:])
    scaler = RobustScaler().fit(data.loc[train,COLUMNS])
    x = scaler.transform(data[COLUMNS])
    km = KMeans(4,n_init=10,random_state=42).fit(x[train])
    data["cluster"] = km.predict(x)
    net = nn.Sequential(nn.Linear(6,8),nn.ReLU(),nn.Linear(8,2),nn.Linear(2,8),nn.ReLU(),nn.Linear(8,6))
    opt = torch.optim.Adam(net.parameters(),lr=.01)
    t = torch.tensor(x[train],dtype=torch.float32)
    for _ in range(200):
        opt.zero_grad()
        loss = (net(t)-t).square().mean()
        loss.backward()
        opt.step()
    def scores(a):
        with torch.no_grad():
            z = torch.tensor(a,dtype=torch.float32)
            return dict(robust=np.abs(a).max(1), reconstruction=(net(z)-z).square().mean(1).numpy())
    # Inject a discontinuity in the window's max speed step. Other features stay fixed.
    synthetic = data.loc[test,COLUMNS].copy()
    synthetic["speed_step"] += 60
    altered = scores(scaler.transform(synthetic))
    results = {}
    for name,s in scores(x).items():
        limit = float(np.quantile(s[val],.95))
        data[name] = s
        data[name+"_flag"] = s>limit
        a,b = s[test],altered[name]
        results[name] = dict(threshold=limit,original_flag_rate=float((a>limit).mean()),
            injected_flag_rate=float((b>limit).mean()),paired_synthetic_AP=float(average_precision_score(
            np.r_[np.zeros(len(a)),np.ones(len(b))],np.r_[a,b])))
    output = Path("data/experiments/telemetry-v1")
    output.mkdir(parents=True,exist_ok=False)
    data.to_parquet(output/"windows.parquet",index=False)
    report = dict(scope="Matched clock windows, different track positions. Synthetic feature perturbations only.",
                  sources=sources,train=keys[:3],validation=keys[3],test=keys[4:],
                  retained=len(data),possible=720,test_windows=int(test.sum()),scores=results,
                  cluster_centres=scaler.inverse_transform(km.cluster_centers_).tolist(),columns=COLUMNS,
                  summaries=data.groupby(["session","driver"])[COLUMNS].mean().reset_index().to_dict("records"))
    (output/"report.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    print(results)


if __name__ == "__main__":
    run()
