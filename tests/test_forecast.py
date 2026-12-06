import pandas as pd
import pytest
import json
import hashlib
from pandas.testing import assert_frame_equal
from apex.forecast import FEATURES, make_examples, run, validate_split


def laps():
    return pd.DataFrame({"session_key": [1]*7, "driver_number": [2]*7,
                         "lap_number": list(range(1, 8)), "lap_duration": [90., 91., 92., 93., 94., 95., 96.]})


def test_features_only_use_completed_laps_and_target_is_next():
    frame = laps()
    before = make_examples(frame, 1).set_index("lap_number", drop=False)
    assert before.loc[3, "target"] == 93.
    assert before.loc[3, "rolling3"] == 91.
    frame.loc[frame.lap_number == 4, "lap_duration"] = 999.
    after = make_examples(frame, 1).set_index("lap_number", drop=False)
    assert_frame_equal(before.loc[[3], FEATURES], after.loc[[3], FEATURES])
    assert after.loc[3, "target"] == 999.


def test_gaps_and_duplicate_keys_cannot_bridge_history():
    frame = laps()
    without = make_examples(frame[frame.lap_number != 4], 1)
    assert without.empty
    with pytest.raises(ValueError, match="Duplicate"):
        make_examples(pd.concat([frame, frame.iloc[:1]]), 1)


def test_split_rejects_leakage_and_empty_groups():
    config = {"splits": {"train": [1], "validation": [2], "calibration": [3], "test": [4]}}
    validate_split(config)
    config["splits"]["test"] = [1]
    with pytest.raises(ValueError, match="more than one"):
        validate_split(config)


def test_complete_experiment_preserves_holdout_and_prevents_overwrite(tmp_path, monkeypatch):
    monkeypatch.setattr("apex.forecast.verify", lambda _: {})
    snapshots = {}
    for session in range(1, 5):
        path = tmp_path / str(session)
        path.mkdir()
        (path / "manifest.json").write_text(json.dumps({"session_key": session}))
        frame = laps().assign(session_key=session)
        frame.to_parquet(path / "laps.parquet", index=False)
        pd.DataFrame([{"date_start": f"2023-0{session}-01T00:00:00Z"}]).to_parquet(path / "sessions.parquet", index=False)
        snapshots[str(session)] = str(path)
    hashes = {key: hashlib.sha256((tmp_path / key / "manifest.json").read_bytes()).hexdigest() for key in snapshots}
    config = {"snapshots": snapshots, "manifest_sha256": hashes, "splits": {"train": [1], "validation": [2], "calibration": [3], "test": [4]}}
    config_path = tmp_path / "config.json"
    config_path.write_text(json.dumps(config))
    output = tmp_path / "experiment"
    run(config_path, output)
    report = json.loads((output / "report.json").read_text())
    assert report["counts"]["test"]["races"] == 1
    assert report["test_selected"]["n"] == 4
    assert pd.read_parquet(output / "test_predictions.parquet").session_key.unique().tolist() == [4]
    with pytest.raises(FileExistsError):
        run(config_path, output)
