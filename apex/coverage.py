"""Audit captured candidate snapshots without selecting a model or data split."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import pandas as pd

from apex.verify import verify


def audit(collection_report: Path) -> dict:
    collection = json.loads(collection_report.read_text())
    entries = collection["results"]
    if not entries or len({entry["session_key"] for entry in entries}) != len(entries):
        raise ValueError("Collection report is empty or contains duplicate session keys")
    races = []
    for entry in entries:
        if entry["error"] or not entry["snapshot"]:
            races.append({"session_key": entry["session_key"], "error": entry["error"]})
            continue
        path = Path(entry["snapshot"])
        verify(path)
        manifest_bytes = (path / "manifest.json").read_bytes()
        manifest = json.loads(manifest_bytes)
        if manifest["session_key"] != entry["session_key"]:
            raise ValueError("Collection session does not match snapshot")
        laps = pd.read_parquet(path / "laps.parquet")
        session = pd.read_parquet(path / "sessions.parquet").iloc[0]
        row = {"session_key": entry["session_key"], "snapshot": str(path),
               "manifest_sha256": hashlib.sha256(manifest_bytes).hexdigest(),
               "year": int(session["year"]), "circuit": session["circuit_short_name"],
               "date_start": session["date_start"], "lap_rows": len(laps),
               "drivers": int(laps.driver_number.nunique()),
               "missing_lap_duration": int(laps.lap_duration.isna().sum()),
               "duplicate_lap_keys": int(laps.duplicated(["driver_number", "lap_number"], keep=False).sum()),
               "pit_rows": manifest["rows"]["pit"], "pit_status": manifest["http_status"]["pit"],
               "stint_rows": manifest["rows"]["stints"], "weather_rows": manifest["rows"]["weather"],
               "race_control_rows": manifest["rows"]["race_control"], "error": None}
        races.append(row)
    return {"collection_report": str(collection_report),
            "collection_sha256": hashlib.sha256(collection_report.read_bytes()).hexdigest(), "races": races}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("collection_report", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    report = audit(args.collection_report)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if args.output.exists():
        raise FileExistsError("Refusing to overwrite an existing audit")
    args.output.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n")
    print(args.output)


if __name__ == "__main__":
    main()
