"""Capture a small, versioned FastF1 timing snapshot; no forecasting features."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import shutil
import tempfile
import uuid

import fastf1
import pandas as pd


def quality_report(laps: pd.DataFrame) -> dict:
    """Describe source records without dropping unusual laps."""
    required = {"DriverNumber", "LapNumber", "LapTime"}
    missing = required - set(laps.columns)
    if missing:
        raise ValueError(f"Missing required lap columns: {sorted(missing)}")
    if laps.empty:
        raise ValueError("No laps returned; refusing to write a successful snapshot")
    keys = ["DriverNumber", "LapNumber"]
    times = pd.to_timedelta(laps["LapTime"], errors="coerce").dt.total_seconds()
    numbers = pd.to_numeric(laps["LapNumber"], errors="coerce")
    return {
        "rows": len(laps),
        "drivers": int(laps["DriverNumber"].nunique()),
        "duplicate_key_rows": int(laps.duplicated(keys, keep=False).sum()),
        "null_key_rows": int(laps[keys].isna().any(axis=1).sum()),
        "missing_lap_time": int(times.isna().sum()),
        "nonpositive_lap_time": int((times <= 0).sum()),
        "invalid_lap_number": int(((numbers <= 0) | ((numbers % 1) != 0)).fillna(False).sum()),
        "null_counts": {str(k): int(v) for k, v in laps.isna().sum().items()},
        "compound_counts": ({str(k): int(v) for k, v in laps["Compound"].fillna("UNKNOWN").value_counts().items()} if "Compound" in laps else {}),
    }


def _hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def capture(year: int, event: str, output: Path) -> Path:
    """Fetch a race and persist source-derived tables plus provenance atomically."""
    cache = output / "cache" / "fastf1"
    cache.mkdir(parents=True, exist_ok=True)
    fastf1.Cache.enable_cache(str(cache))
    session = fastf1.get_session(year, event, "R")
    # FastF1 can log and swallow errors for optional components; check each below.
    session.load(laps=True, telemetry=False, weather=True, messages=True)
    laps = pd.DataFrame(session.laps).copy()
    weather = pd.DataFrame(session.weather_data).copy()
    messages = pd.DataFrame(session.race_control_messages).copy()
    report = quality_report(laps)
    if weather.empty or messages.empty:
        raise RuntimeError("Weather or race control data is empty; snapshot not published. Inspect source logs.")
    snapshots = output / "raw" / "fastf1"
    snapshots.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    destination = snapshots / f"{year}-{stamp}-{uuid.uuid4().hex[:8]}"
    temp = Path(tempfile.mkdtemp(prefix=".capture-", dir=snapshots))
    try:
        for name, frame in (("laps", laps), ("weather", weather), ("race_control", messages)):
            frame.to_parquet(temp / f"{name}.parquet", index=False)
        files = {p.name: {"sha256": _hash(p), "bytes": p.stat().st_size} for p in sorted(temp.glob("*.parquet"))}
        manifest = {
            "schema_version": 1, "source": "FastF1", "year": year,
            "event_query": event, "session": "R", "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
            "fastf1_version": fastf1.__version__, "pandas_version": pd.__version__,
            "python_version": platform.python_version(), "files": files,
            "rows": {"laps": len(laps), "weather": len(weather), "race_control": len(messages)},
            "quality": report,
            "limitations": ["Parsed source tables, not original HTTP payloads", "Historical availability at prediction time is not established", "Upstream data rights require separate review"],
        }
        (temp / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
        temp.rename(destination)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True)
        raise
    return destination


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--year", type=int, default=2023)
    parser.add_argument("--event", default="Bahrain")
    parser.add_argument("--output", type=Path, default=Path("data"))
    args = parser.parse_args()
    print(capture(args.year, args.event, args.output))


if __name__ == "__main__":
    main()
