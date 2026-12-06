"""Capture one explicitly bounded OpenF1 car-data window for a quality audit."""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import uuid

import pandas as pd
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry


def capture(session: int, driver: int, start: str, end: str, output: Path) -> Path:
    start_ts, end_ts = pd.Timestamp(start), pd.Timestamp(end)
    if start_ts.tzinfo is None or end_ts.tzinfo is None or not (timedelta(0) < end_ts.to_pydatetime() - start_ts.to_pydatetime() <= timedelta(minutes=5)):
        raise ValueError("Provide timezone-aware start and end, with a window of at most five minutes")
    # Query key `date>` encodes to `date>=value`: the separator is the equals sign.
    params = {"session_key": session, "driver_number": driver, "date>": start, "date<": end}
    client = requests.Session()
    client.mount("https://", HTTPAdapter(max_retries=Retry(total=3, backoff_factor=2, status_forcelist=[429, 500, 502, 503, 504], respect_retry_after_header=True)))
    try:
        response = client.get("https://api.openf1.org/v1/car_data", params=params, timeout=(10, 90))
        response.raise_for_status()
        rows = response.json()
    finally:
        client.close()
    if not isinstance(rows, list) or not rows:
        raise ValueError("No telemetry returned")
    frame = pd.DataFrame(rows)
    required = {"date", "session_key", "driver_number", "speed", "throttle", "brake", "rpm", "n_gear", "drs"}
    if missing := required - set(frame):
        raise ValueError(f"Missing telemetry fields: {sorted(missing)}")
    dates = pd.to_datetime(frame.date, utc=True, format="ISO8601", errors="coerce")
    if dates.isna().any() or not dates.between(start_ts, end_ts, inclusive="left").all() or not (frame.session_key == session).all() or not (frame.driver_number == driver).all():
        raise ValueError("Telemetry response is outside requested scope")
    delta = dates.sort_values().diff().dt.total_seconds().dropna()
    report = {"rows": len(frame), "duplicate_timestamps": int(dates.duplicated().sum()),
              "input_out_of_order": int((dates.diff().dt.total_seconds().dropna() < 0).sum()),
              "median_interval_seconds": float(delta.median()) if len(delta) else None,
              "max_interval_seconds": float(delta.max()) if len(delta) else None,
              "null_counts": {k: int(v) for k, v in frame.isna().sum().items()}}
    root = output / "raw" / "openf1_telemetry"
    root.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(prefix=".capture-", dir=root))
    destination = root / f"{session}-{driver}-{uuid.uuid4().hex[:12]}"
    try:
        (temp / "car_data.json").write_bytes(response.content)
        frame.to_parquet(temp / "car_data.parquet", index=False)
        files = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(temp.iterdir())}
        manifest = {"source": "OpenF1", "endpoint": "car_data", "request_parameters": params,
                    "retrieved_at_utc": datetime.now(timezone.utc).isoformat(), "files_sha256": files,
                    "quality": report, "limitations": ["Sampled signals, not continuous truth", "Not aligned to lap boundaries", "Review redistribution rights"]}
        (temp / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
        temp.rename(destination)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True)
        raise
    return destination


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--session", type=int, required=True)
    parser.add_argument("--driver", type=int, required=True)
    parser.add_argument("--start", required=True)
    parser.add_argument("--end", required=True)
    parser.add_argument("--output", type=Path, default=Path("data"))
    args = parser.parse_args()
    print(capture(args.session, args.driver, args.start, args.end, args.output))


if __name__ == "__main__":
    main()
