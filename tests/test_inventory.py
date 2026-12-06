from datetime import datetime, timezone
import json
import pytest
from apex.inventory import capture, select_sessions


def record(key, end, cancelled=False):
    return {"session_key": key, "meeting_key": key, "year": 2023, "session_name": "Race", "session_type": "Race",
            "date_start": "2023-01-01T00:00:00Z", "date_end": end, "circuit_key": 1,
            "circuit_short_name": "Example", "country_name": "Example", "location": "Example", "is_cancelled": cancelled}


def test_only_completed_non_cancelled_races_are_candidates():
    rows = [record(2, "2023-01-01T02:00:00Z"), record(1, "2023-01-01T01:00:00Z"),
            record(3, None), record(4, "2023-01-01T01:00:00Z", True), record(5, "2025-01-01T00:00:00Z")]
    frame, summary = select_sessions(rows, [2023], datetime(2024, 1, 1, tzinfo=timezone.utc))
    assert frame.session_key.tolist() == [1, 2]
    assert summary["included"] == 2
    assert summary["invalid_or_not_completed"] == 2


def test_inventory_rejects_duplicate_keys_and_naive_cutoff():
    row = record(1, "2023-01-01T01:00:00Z")
    with pytest.raises(ValueError, match="duplicate"):
        select_sessions([row, row], [2023], datetime(2024, 1, 1, tzinfo=timezone.utc))
    with pytest.raises(ValueError, match="timezone-aware"):
        select_sessions([row], [2023], datetime(2024, 1, 1))


def test_capture_stores_source_and_manifest(tmp_path, monkeypatch):
    row = record(1, "2023-01-01T01:00:00Z")
    class Response:
        content = json.dumps([row]).encode()
        def raise_for_status(self): pass
        def json(self): return [row]
    class Session:
        def mount(self, *args): pass
        def get(self, url, *, params, timeout):
            assert params == {"year": 2023, "session_name": "Race"}
            return Response()
        def close(self): pass
    monkeypatch.setattr("apex.inventory.requests.Session", Session)
    path = capture([2023], tmp_path)
    assert json.loads((path / "manifest.json").read_text())["summary"]["included"] == 1
    assert (path / "sessions-2023.json").exists()
    assert (path / "inventory.parquet").exists()
