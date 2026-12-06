import hashlib
import json

import pandas as pd
import pytest

from apex.normalize import COLUMNS, normalize


def source_snapshot(tmp_path):
    source = tmp_path / "source"
    source.mkdir()
    def lap(number, duration, start):
        row = {key: None for key in COLUMNS}
        row.update(session_key=123, meeting_key=7, driver_number=1, lap_number=number,
                   date_start=start, lap_duration=duration, is_pit_out_lap=False)
        return row
    records = [lap(1, 90.0, "2023-01-01T00:00:00Z"),
               lap(3, None, "2023-01-01T00:03:00.123Z"),
               lap(3, -1.0, "2023-01-01T00:02:00Z")]
    (source / "laps.json").write_text(json.dumps(records))
    pd.DataFrame(records).to_parquet(source / "laps.parquet", index=False)
    files = {p.name: {"sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in source.iterdir()}
    (source / "manifest.json").write_text(json.dumps({"session_key": 123, "files": files,
        "rows": {"laps": 3}, "http_status": {"laps": 200}}))
    return source


def test_normalize_flags_and_reuses_verified_output(tmp_path):
    source = source_snapshot(tmp_path)
    path = normalize(source, tmp_path)
    laps = pd.read_parquet(path / "laps.parquet")
    assert laps.quality_quarantine.tolist() == [False, True, True]
    assert laps.quality_missing_duration.sum() == 1
    assert laps.quality_missing_start.sum() == 0
    assert normalize(source, tmp_path) == path
    (path / "laps.parquet").write_bytes(b"corrupt")
    with pytest.raises(ValueError, match="integrity"):
        normalize(source, tmp_path)


def test_normalize_rejects_corrupt_source(tmp_path):
    source = source_snapshot(tmp_path)
    (source / "laps.json").write_text("[]")
    with pytest.raises(ValueError, match="Checksum mismatch"):
        normalize(source, tmp_path)
