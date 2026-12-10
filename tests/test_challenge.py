import pytest
import pandas as pd
import numpy as np

pytest.importorskip("torch")
from apex.challenge import design, predict


def test_anchor_and_future_isolation():
    frame = pd.DataFrame(dict(lap_number=[7],last_lap=[92.],lag2=[90.],lag3=[130.],rolling3=[104.]))
    x,m = design(frame.assign(target=200,compound="SOFT"))
    assert m.item()==92
    assert x.lag3_offset.item()==38
    pd.testing.assert_frame_equal(x,design(frame.assign(target=1,compound="WET"))[0])
    assert predict({},frame,"median")["median"].item()==92


def test_frozen_partitions():
    import json
    from pathlib import Path
    cfg = json.loads(Path("configs/screened_v2.json").read_text())
    keys = cfg["development"]+cfg["calibration"]+cfg["test"]
    assert len(set(keys))==len(keys)
    assert set(map(str,keys))==set(cfg["sources"])
    r = json.loads(Path("experiments/screened-v2/report.json").read_text())
    assert set(map(int,r["by_race"]))<=set(cfg["test"])
    assert sum(g["n"] for g in r["by_race"].values())==r["test"]["n"]
    assert np.isclose(r["test"]["width"],2*r["radius"])


def test_relative_forecast_shifts_with_circuit_pace():
    from apex.relative import design as relative_design, predict as relative_predict
    class Correction:
        def predict(self, x):
            return x.latest_change.to_numpy()*.25
    a = pd.DataFrame(dict(lap_number=[7],last_lap=[92.],lag2=[90.],lag3=[89.]))
    b = a.copy()
    b[["last_lap","lag2","lag3"]] += 17
    pd.testing.assert_frame_equal(relative_design(a),relative_design(b))
    for k,p in relative_predict(Correction(),a).items():
        np.testing.assert_allclose(relative_predict(Correction(),b)[k],p+17)
