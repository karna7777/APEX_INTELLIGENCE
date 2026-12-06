"""Create an audited, non-model-ready canonical lap table from a snapshot."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile

import pandas as pd
from apex.verify import verify

VERSION = "2"
COLUMNS = ["session_key", "meeting_key", "driver_number", "lap_number", "date_start",
           "lap_duration", "duration_sector_1", "duration_sector_2", "duration_sector_3",
           "i1_speed", "i2_speed", "st_speed", "is_pit_out_lap"]


def normalize(snapshot: Path, output: Path) -> Path:
    verify(snapshot)
    source_manifest = (snapshot / "manifest.json").read_bytes()
    source_hash = hashlib.sha256(source_manifest).hexdigest()
    manifest = json.loads(source_manifest)
    raw = pd.read_parquet(snapshot / "laps.parquet")
    missing = set(COLUMNS) - set(raw.columns)
    if missing:
        raise ValueError(f"Missing required columns: {sorted(missing)}")
    frame = raw[COLUMNS].copy()
    for name in ["session_key", "meeting_key", "driver_number", "lap_number"]:
        frame[name] = pd.to_numeric(frame[name], errors="coerce")
    frame["date_start"] = pd.to_datetime(frame["date_start"], utc=True, format="ISO8601", errors="coerce")
    for name in ["lap_duration", "duration_sector_1", "duration_sector_2", "duration_sector_3", "i1_speed", "i2_speed", "st_speed"]:
        frame[name] = pd.to_numeric(frame[name], errors="coerce")
    keys = ["session_key", "driver_number", "lap_number"]
    invalid_key = frame[keys].isna().any(axis=1) | (frame["lap_number"] <= 0) | (frame["lap_number"] % 1 != 0)
    invalid_key |= frame["session_key"] != manifest["session_key"]
    duplicate = frame.duplicated(keys, keep=False)
    invalid_duration = frame["lap_duration"].notna() & (frame["lap_duration"] <= 0)
    frame["quality_invalid_key"] = invalid_key
    frame["quality_duplicate_key"] = duplicate
    frame["quality_nonpositive_duration"] = invalid_duration
    frame["quality_missing_duration"] = frame["lap_duration"].isna()
    frame["quality_missing_start"] = frame["date_start"].isna()
    frame["quality_quarantine"] = invalid_key | duplicate | invalid_duration
    frame = frame.sort_values(keys, kind="stable", na_position="last").reset_index(drop=True)
    gaps = 0
    nonmonotonic = 0
    for _, group in frame[~frame.quality_quarantine].groupby("driver_number"):
        gaps += int((group["lap_number"].diff().dropna() > 1).sum())
        nonmonotonic += int((group["date_start"].diff().dropna() <= pd.Timedelta(0)).sum())
    report = {"rows": len(frame), "quarantined": int(frame.quality_quarantine.sum()),
              "missing_duration": int(frame.quality_missing_duration.sum()),
              "missing_start": int(frame.quality_missing_start.sum()),
              "duplicate_key_rows": int(duplicate.sum()), "lap_number_gaps": gaps,
              "non_increasing_start_times": nonmonotonic,
              "null_counts": {k: int(v) for k, v in frame[COLUMNS].isna().sum().items()}}
    root = output / "interim" / "openf1"
    root.mkdir(parents=True, exist_ok=True)
    destination = root / f"{manifest['session_key']}-{source_hash[:16]}-v{VERSION}"
    if destination.exists():
        existing = json.loads((destination / "manifest.json").read_text())
        data_hash = hashlib.sha256((destination / "laps.parquet").read_bytes()).hexdigest()
        if existing["source_manifest_sha256"] != source_hash or existing["laps_sha256"] != data_hash:
            raise ValueError("Existing interim snapshot failed integrity check")
        return destination
    temp = Path(tempfile.mkdtemp(prefix=".normalize-", dir=root))
    try:
        frame.to_parquet(temp / "laps.parquet", index=False)
        result = {"normalizer_version": VERSION, "source_manifest_sha256": source_hash,
                  "source_snapshot": snapshot.name, "session_key": manifest["session_key"],
                  "laps_sha256": hashlib.sha256((temp / "laps.parquet").read_bytes()).hexdigest(),
                  "quality": report,
                  "limitations": ["Retrospective source records, not point-in-time features", "Quarantined rows retained and flagged", "Lap start times are approximate"]}
        (temp / "manifest.json").write_text(json.dumps(result, indent=2, sort_keys=True) + "\n")
        temp.rename(destination)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True)
        raise
    return destination


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--output", type=Path, default=Path("data"))
    args = parser.parse_args()
    print(normalize(args.snapshot, args.output))


if __name__ == "__main__":
    main()
