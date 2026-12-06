import pytest
import json
from apex.telemetry import capture


@pytest.mark.parametrize("start,end", [
    ("2023-01-01T00:00:00", "2023-01-01T00:01:00"),
    ("2023-01-01T00:00:00Z", "2023-01-01T00:06:00Z"),
    ("2023-01-01T00:01:00Z", "2023-01-01T00:00:00Z"),
])
def test_rejects_unbounded_or_naive_windows(tmp_path, start, end):
    with pytest.raises(ValueError, match="timezone-aware"):
        capture(1, 1, start, end, tmp_path)


def test_sample_capture_checks_scope_and_query(tmp_path, monkeypatch):
    sample = [{"date": "2023-01-01T00:00:00.500Z", "session_key": 1, "driver_number": 2,
               "speed": 200, "throttle": 90, "brake": 0, "rpm": 9000, "n_gear": 6, "drs": 0}]
    class Response:
        content = json.dumps(sample).encode()
        def raise_for_status(self): pass
        def json(self): return sample
    class Session:
        def mount(self, *args): pass
        def get(self, url, *, params, timeout):
            assert params["date>"] == "2023-01-01T00:00:00Z"
            return Response()
        def close(self): pass
    monkeypatch.setattr("apex.telemetry.requests.Session", Session)
    result = capture(1, 2, "2023-01-01T00:00:00Z", "2023-01-01T00:01:00Z", tmp_path)
    assert json.loads((result / "manifest.json").read_text())["quality"]["rows"] == 1
    with pytest.raises(ValueError, match="outside requested scope"):
        capture(1, 3, "2023-01-01T00:00:00Z", "2023-01-01T00:01:00Z", tmp_path)
