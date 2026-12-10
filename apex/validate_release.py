"""Check the local historical release, including artifact replay and warm inference."""
import json
import platform
import time

import numpy as np
from fastapi.testclient import TestClient
from apex.api import app, artifact, records, forecast, History, report, ROOT, LOCAL
from apex.benchmark import digest
from apex.relative import predict


def main():
    r = report("screened-v3")
    if digest(ROOT/("data/local-release.json" if LOCAL else "configs/screened_v3.json")) != r["lock_sha256"]:
        raise ValueError("Protocol changed")
    for name,sha in r["code"].items():
        if digest(ROOT/"apex"/(name+".py")) != sha:
            raise ValueError(f"Research source changed: {name}")
    b = artifact()
    f = records("screened-v3/predictions.parquet")
    p = predict(b["models"],f)[b["selected"]]
    np.testing.assert_allclose(p,f.prediction,atol=1e-5,rtol=0)
    np.testing.assert_allclose(np.mean(abs(f.target-p)),r["test"]["mae_seconds"],atol=1e-5)
    q = History(lap=15,history=[91.,90.8,90.6])
    forecast(q)
    times = []
    for _ in range(100):
        start = time.perf_counter_ns()
        forecast(q)
        times.append((time.perf_counter_ns()-start)/1e6)
    with TestClient(app) as c:
        for route in ["/","/api/research","/api/telemetry",*["/api/replay/"+k for k in r["by_race"]]]:
            c.get(route).raise_for_status()
        c.post("/api/forecast",json=q.model_dump()).raise_for_status()
        if c.get("/api/replay/0").status_code!=404:
            raise ValueError("Missing race contract")
    print(json.dumps(dict(replayed=len(p),platform=platform.platform(),python=platform.python_version(),
                          warm_handler_ms_100_calls_batch_one=dict(p50=np.median(times),p95=np.percentile(times,95))),indent=2))


if __name__ == "__main__":
    main()
