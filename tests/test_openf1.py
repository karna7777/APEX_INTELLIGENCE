import pandas as pd
import pytest
import json
from apex.openf1 import capture, lap_quality
from apex.verify import verify


def test_openf1_quality_flags_duplicates_and_nulls():
    frame = pd.DataFrame({"driver_number": [1, 1, 2], "lap_number": [1, 1, 2], "lap_duration": [90, None, -2]})
    report = lap_quality(frame)
    assert report["duplicate_key_rows"] == 2
    assert report["missing_lap_duration"] == 1
    assert report["nonpositive_lap_duration"] == 1


def test_openf1_rejects_invalid_schema():
    with pytest.raises(ValueError, match="Missing lap fields"):
        lap_quality(pd.DataFrame({"lap_number": [1]}))


def test_capture_records_optional_404_and_snapshot(tmp_path, monkeypatch):
    requests = []
    class Response:
        def __init__(self, endpoint):
            self.status_code = 404 if endpoint == "pit" else 200
            rows = {"sessions": [{"session_type": "Race"}],
                    "laps": [{"driver_number": 1, "lap_number": 1, "lap_duration": 90.0}]}
            self.payload = rows.get(endpoint, [])
            self.content = json.dumps(self.payload).encode()

        def raise_for_status(self):
            if self.status_code != 200:
                raise RuntimeError("HTTP error")

        def json(self):
            return self.payload

    class Session:
        def mount(self, *args): pass
        def get(self, url, **kwargs):
            endpoint = url.rsplit("/", 1)[-1]
            requests.append(endpoint)
            return Response(endpoint)
        def close(self): pass

    monkeypatch.setattr("apex.openf1.requests.Session", Session)
    monkeypatch.setattr("apex.openf1.time.sleep", lambda _: None)
    path = capture(123, tmp_path)
    manifest = json.loads((path / "manifest.json").read_text())
    assert manifest["http_status"]["pit"] == 404
    assert manifest["rows"]["laps"] == 1
    assert pd.read_parquet(path / "laps.parquet").iloc[0].lap_duration == 90
    assert verify(path)["rows"]["laps"] == 1
    assert capture(123, tmp_path, reuse=True) == path
    requests.clear()
    refreshed = capture(123, tmp_path, base=path, refresh=("laps",))
    assert requests == ["laps"]
    new_manifest = json.loads((refreshed / "manifest.json").read_text())
    assert new_manifest["refreshed_endpoints"] == ["laps"]
    assert new_manifest["endpoint_provenance"]["sessions"]["origin_snapshot"] == path.name
    assert new_manifest["endpoint_provenance"]["laps"]["origin_snapshot"] == "this_snapshot"
    assert verify(refreshed)["rows"]["laps"] == 1
    def fail_request(self, url, **kwargs):
        raise RuntimeError("upstream failure")
    monkeypatch.setattr(Session, "get", fail_request)
    before = set((tmp_path / "raw" / "openf1").iterdir())
    with pytest.raises(RuntimeError, match="upstream failure"):
        capture(123, tmp_path, base=path, refresh=("laps",))
    assert set((tmp_path / "raw" / "openf1").iterdir()) == before
    with pytest.raises(ValueError, match="cannot be combined"):
        capture(123, tmp_path, reuse=True, base=path, refresh=("laps",))
    with pytest.raises(ValueError, match="does not match"):
        capture(999, tmp_path, base=path, refresh=("laps",))
    (path / "laps.json").write_text("[]")
    with pytest.raises(ValueError, match="Checksum mismatch"):
        verify(path)
