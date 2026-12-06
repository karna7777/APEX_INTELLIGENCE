"""Compare observed pit-event lap numbers with retrospective stint starts."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import pandas as pd

from apex.verify import verify


def compare(pit: pd.DataFrame, stints: pd.DataFrame) -> dict:
    if {"driver_number", "lap_number", "date"} - set(pit) or {"driver_number", "lap_start"} - set(stints):
        raise ValueError("Missing pit or stint fields")
    starts = set(zip(stints.driver_number, stints.lap_start))
    same = [((row.driver_number, row.lap_number) in starts) for row in pit.itertuples()]
    following = [((row.driver_number, row.lap_number + 1) in starts) for row in pit.itertuples()]
    return {"pit_records": len(pit), "matches_same_lap": sum(same), "matches_next_lap": sum(following),
            "matches_both": sum(a and b for a, b in zip(same, following)),
            "matches_neither": sum(not (a or b) for a, b in zip(same, following)),
            "missing_pit_timestamps": int(pit.date.isna().sum())}


def timestamp_offsets(pit: pd.DataFrame, laps: pd.DataFrame) -> dict:
    """Compare pit lap to last recorded lap-start at its timestamp, without asserting membership."""
    if {"driver_number", "lap_number", "date"} - set(pit) or {"driver_number", "lap_number", "date_start"} - set(laps):
        raise ValueError("Missing pit or lap timestamp fields")
    events, timing = pit.copy(), laps.copy()
    events["date"] = pd.to_datetime(events.date, format="ISO8601", utc=True, errors="coerce")
    timing["date_start"] = pd.to_datetime(timing.date_start, format="ISO8601", utc=True, errors="coerce")
    offsets = []
    for driver, group in events.dropna(subset=["date"]).groupby("driver_number"):
        starts = timing[(timing.driver_number == driver) & timing.date_start.notna()].sort_values("date_start")
        if starts.empty:
            continue
        joined = pd.merge_asof(group.sort_values("date"), starts[["date_start", "lap_number"]],
                               left_on="date", right_on="date_start", direction="backward",
                               suffixes=("_pit", "_timing"))
        offsets.extend((joined.lap_number_pit - joined.lap_number_timing).dropna().tolist())
    counts = pd.Series(offsets, dtype="float64").value_counts().sort_index()
    return {"matched_records": len(offsets), "pit_lap_minus_last_started_lap": {str(int(k)): int(v) for k, v in counts.items()}}


def audit(config: Path) -> dict:
    config_data = json.loads(config.read_text())
    result = {}
    for session, location in config_data["snapshots"].items():
        path = Path(location)
        verify(path)
        manifest_bytes = (path / "manifest.json").read_bytes()
        if hashlib.sha256(manifest_bytes).hexdigest() != config_data["manifest_sha256"][session]:
            raise ValueError(f"Snapshot manifest mismatch: {session}")
        manifest = json.loads(manifest_bytes)
        if manifest["http_status"]["pit"] == 404 or not manifest["rows"]["pit"]:
            result[session] = {"pit_status": manifest["http_status"]["pit"], "comparison": None}
            continue
        if not manifest["rows"]["stints"]:
            result[session] = {"pit_status": manifest["http_status"]["pit"], "comparison": None}
            continue
        pit = pd.read_parquet(path / "pit.parquet")
        result[session] = {"pit_status": manifest["http_status"]["pit"], "comparison": compare(
            pit, pd.read_parquet(path / "stints.parquet")),
            "timestamp_comparison": timestamp_offsets(pit, pd.read_parquet(path / "laps.parquet"))}
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    args = parser.parse_args()
    print(json.dumps(audit(args.config), indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
