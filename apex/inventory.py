"""Inventory completed OpenF1 race sessions without downloading race data."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import time
import uuid

import pandas as pd
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry


def select_sessions(rows: list[dict], years: list[int], cutoff: datetime) -> tuple[pd.DataFrame, dict]:
    if cutoff.tzinfo is None:
        raise ValueError("Cutoff must be timezone-aware")
    frame = pd.DataFrame(rows)
    columns = ["session_key", "meeting_key", "year", "session_name", "session_type", "date_start", "date_end", "circuit_key", "circuit_short_name", "country_name", "location", "is_cancelled"]
    if frame.empty or (missing := set(columns) - set(frame.columns)):
        raise ValueError(f"No sessions or missing fields: {sorted(missing) if not frame.empty else 'empty'}")
    if frame.session_key.isna().any() or frame.session_key.duplicated().any():
        raise ValueError("Missing or duplicate session key")
    if not frame.year.isin(years).all():
        raise ValueError("Provider returned a year outside the request")
    ends = pd.to_datetime(frame.date_end, utc=True, format="ISO8601", errors="coerce")
    starts = pd.to_datetime(frame.date_start, utc=True, format="ISO8601", errors="coerce")
    completed = ends.notna() & starts.notna() & (ends > starts) & (ends < pd.Timestamp(cutoff))
    cancelled = frame.is_cancelled.fillna(True).astype(bool)
    race = frame.session_name.eq("Race") & frame.session_type.eq("Race")
    keep = completed & ~cancelled & race
    result = frame.loc[keep, columns].copy()
    result["date_start"] = starts[keep]
    result["date_end"] = ends[keep]
    result = result.sort_values(["date_start", "session_key"]).reset_index(drop=True)
    return result, {"returned": len(frame), "included": int(keep.sum()),
                    "invalid_or_not_completed": int((~completed).sum()),
                    "cancelled_or_unknown": int(cancelled.sum()), "not_race": int((~race).sum())}


def capture(years: list[int], output: Path) -> Path:
    if not years or len(set(years)) != len(years) or any(year < 2023 for year in years):
        raise ValueError("Provide unique OpenF1 seasons from 2023 onward")
    years = sorted(years)
    now = datetime.now(timezone.utc)
    root = output / "raw" / "openf1_inventory"
    root.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(prefix=".inventory-", dir=root))
    destination = root / f"{'-'.join(map(str, years))}-{now:%Y%m%dT%H%M%S%fZ}-{uuid.uuid4().hex[:8]}"
    client = requests.Session()
    client.mount("https://", HTTPAdapter(max_retries=Retry(total=3, backoff_factor=2, status_forcelist=[429, 500, 502, 503, 504], respect_retry_after_header=True)))
    try:
        rows = []
        for index, year in enumerate(years):
            if index:
                time.sleep(2.1)
            response = client.get("https://api.openf1.org/v1/sessions", params={"year": year, "session_name": "Race"}, timeout=(10, 90))
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, list) or not payload:
                raise ValueError(f"No race sessions returned for {year}")
            if any(record.get("year") != year for record in payload):
                raise ValueError(f"Unexpected season in response for {year}")
            (temp / f"sessions-{year}.json").write_bytes(response.content)
            rows.extend(payload)
        result, summary = select_sessions(rows, years, now)
        if result.empty:
            raise ValueError("No completed race sessions returned")
        result.to_parquet(temp / "inventory.parquet", index=False)
        files = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(temp.iterdir())}
        manifest = {"source": "OpenF1", "endpoint": "sessions", "years": years, "retrieved_at_utc": now.isoformat(),
                    "request_parameters": {"session_name": "Race"}, "summary": summary, "files_sha256": files,
                    "limitations": ["Session listing is not proof of endpoint completeness", "No train/validation/test assignment", "Review rights before redistribution"]}
        (temp / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
        temp.rename(destination)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True)
        raise
    finally:
        client.close()
    return destination


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--years", nargs="+", type=int, required=True)
    parser.add_argument("--output", type=Path, default=Path("data"))
    args = parser.parse_args()
    print(capture(args.years, args.output))


if __name__ == "__main__":
    main()
