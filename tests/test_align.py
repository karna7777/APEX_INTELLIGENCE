import pandas as pd
import pytest
import hashlib
import json
from apex.align import align, run


def data():
    laps = pd.DataFrame({"session_key": [1, 1, 1], "driver_number": [2, 2, 2],
                         "lap_number": [1, 2, 3], "quality_quarantine": [False]*3,
                         "date_start": ["2023-01-01T00:00:00Z", "2023-01-01T00:00:02Z", "2023-01-01T00:00:04Z"]})
    samples = pd.DataFrame({"session_key": [1]*4, "driver_number": [2]*4,
        "date": ["2023-01-01T00:00:00.100Z", "2023-01-01T00:00:01.900Z", "2023-01-01T00:00:02.300Z", "2023-01-01T00:00:03.800Z"],
        "speed": [10, 20, 30, 40], "throttle": [0, 1, 2, 3], "brake": [0, 100, 0, 100],
        "rpm": [1, 2, 3, 4], "n_gear": [1, 2, 3, 4], "drs": [0, 0, 1, 1]})
    return laps, samples


def test_backward_resampling_staleness_and_lap_boundaries():
    laps, samples = data()
    result = align(laps, samples, session=1, driver=2, frequency_ms=250, max_age_ms=500, boundary_guard_ms=250)
    at = result.set_index("grid_time")
    def row(t): return at.loc[pd.Timestamp(f"2023-01-01T00:00:{t}Z")]
    assert row("00.250").speed == 10
    assert not row("01.000").sample_available  # last sample is stale
    assert not row("02.000").sample_available  # previous lap cannot carry over
    assert row("02.500").speed == 30
    assert row("02.000").near_approximate_boundary
    assert (result.loc[result.sample_available, "sample_age_ms"] >= 0).all()
    assert (result.loc[result.sample_available, "sample_age_ms"] <= 500).all()
    assert result.lap_number.max() == 2  # last lap lacks an end boundary


def test_gaps_and_bad_inputs_are_not_silently_merged():
    laps, samples = data()
    laps.loc[1, "lap_number"] = 4
    laps.loc[2, "lap_number"] = 5
    with pytest.raises(ValueError, match="No grid points overlap"):
        align(laps, samples.iloc[:2], session=1, driver=2)
    laps, samples = data()
    with pytest.raises(ValueError, match="duplicate telemetry"):
        align(laps, pd.concat([samples, samples.iloc[:1]]), session=1, driver=2)
    samples.loc[0, "driver_number"] = 9
    with pytest.raises(ValueError, match="mixed or incorrect"):
        align(laps, samples, session=1, driver=2)


def test_artifact_provenance_reuse_and_integrity(tmp_path):
    laps, samples = data()
    interim, telemetry = tmp_path / "lap-input", tmp_path / "telemetry-input"
    interim.mkdir()
    telemetry.mkdir()
    laps.to_parquet(interim / "laps.parquet", index=False)
    samples.to_parquet(telemetry / "car_data.parquet", index=False)
    def digest(path): return hashlib.sha256(path.read_bytes()).hexdigest()
    (interim / "manifest.json").write_text(json.dumps({"session_key": 1, "laps_sha256": digest(interim / "laps.parquet")}))
    (telemetry / "manifest.json").write_text(json.dumps({"request_parameters": {"session_key": 1, "driver_number": 2},
                                                          "files_sha256": {"car_data.parquet": digest(telemetry / "car_data.parquet")}}))
    options = dict(frequency_ms=250, max_age_ms=500, boundary_guard_ms=1000)
    path = run(interim, telemetry, tmp_path, **options)
    assert run(interim, telemetry, tmp_path, **options) == path
    assert json.loads((path / "manifest.json").read_text())["config"]["max_age_ms"] == 500
    (telemetry / "car_data.parquet").write_bytes(b"changed")
    with pytest.raises(ValueError, match="Checksum mismatch"):
        run(interim, telemetry, tmp_path, **options)
