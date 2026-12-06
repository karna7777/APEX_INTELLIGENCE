import json
from pathlib import Path
import pytest

from apex.collect import collect
from apex.coverage import audit


def test_collection_records_individual_failures_without_hiding_them(tmp_path, monkeypatch):
    config = tmp_path / "config.json"
    config.write_text(json.dumps({"sessions": [1, 2]}))
    def fake_capture(key, output, reuse):
        if key == 2:
            raise RuntimeError("upstream unavailable")
        return output / "one"
    monkeypatch.setattr("apex.collect.capture", fake_capture)
    monkeypatch.setattr("apex.collect.time.sleep", lambda _: None)
    assert collect(config, tmp_path) == 1
    report = next((tmp_path / "reports").glob("collection-*.json"))
    rows = json.loads(report.read_text())["results"]
    assert rows[0]["snapshot"] == str(tmp_path / "one")
    assert "upstream unavailable" in rows[1]["error"]


def test_audit_retains_failure_and_rejects_duplicate_sessions(tmp_path):
    path = tmp_path / "collection.json"
    failure = {"session_key": 1, "snapshot": None, "error": "unavailable"}
    path.write_text(json.dumps({"results": [failure]}))
    assert audit(path)["races"] == [{"session_key": 1, "error": "unavailable"}]
    path.write_text(json.dumps({"results": [failure, failure]}))
    with pytest.raises(ValueError, match="duplicate"):
        audit(path)
