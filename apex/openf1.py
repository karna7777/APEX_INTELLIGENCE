"""Capture OpenF1 historical session records as immutable local snapshots."""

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

ENDPOINTS = ("sessions", "laps", "stints", "weather", "race_control", "pit", "drivers")


def lap_quality(laps: pd.DataFrame) -> dict:
    required = {"driver_number", "lap_number", "lap_duration"}
    if missing := required - set(laps.columns):
        raise ValueError(f"Missing lap fields: {sorted(missing)}")
    if laps.empty:
        raise ValueError("Empty laps")
    keys = ["driver_number", "lap_number"]
    durations = pd.to_numeric(laps["lap_duration"], errors="coerce")
    return {"rows": len(laps), "drivers": int(laps.driver_number.nunique()),
            "duplicate_key_rows": int(laps.duplicated(keys, keep=False).sum()),
            "null_key_rows": int(laps[keys].isna().any(axis=1).sum()),
            "missing_lap_duration": int(durations.isna().sum()),
            "nonpositive_lap_duration": int((durations <= 0).sum()),
            "null_counts": {str(k): int(v) for k, v in laps.isna().sum().items()}}


def capture(session_key: int, output: Path, *, reuse: bool = False,
            base: Path | None = None, refresh: tuple[str, ...] = ()) -> Path:
    root = output / "raw" / "openf1"
    root.mkdir(parents=True, exist_ok=True)
    if reuse and (base is not None or refresh):
        raise ValueError("Reuse cannot be combined with endpoint refresh")
    if bool(base) != bool(refresh):
        raise ValueError("Endpoint refresh requires both a base snapshot and endpoint names")
    if set(refresh) - set(ENDPOINTS) or len(set(refresh)) != len(refresh):
        raise ValueError("Invalid or duplicate refresh endpoints")
    base_manifest = None
    if base is not None:
        from apex.verify import verify
        verify(base)
        base_manifest = json.loads((base / "manifest.json").read_text())
        if base_manifest.get("source") != "OpenF1" or base_manifest.get("session_key") != session_key or base_manifest.get("endpoints") != list(ENDPOINTS):
            raise ValueError("Base snapshot does not match this session and endpoint set")
    if reuse:
        from apex.verify import verify
        candidates = sorted(root.glob(f"{session_key}-*"), reverse=True)
        for candidate in candidates:
            try:
                manifest = json.loads((candidate / "manifest.json").read_text())
                if manifest["source"] == "OpenF1" and manifest["session_key"] == session_key and manifest["endpoints"] == list(ENDPOINTS):
                    verify(candidate)
                    return candidate
            except (OSError, ValueError, KeyError, TypeError):
                continue
    temp = Path(tempfile.mkdtemp(prefix=".capture-", dir=root))
    destination = root / f"{session_key}-{datetime.now(timezone.utc):%Y%m%dT%H%M%S%fZ}-{uuid.uuid4().hex[:8]}"
    client = requests.Session()
    retry = Retry(total=3, backoff_factor=2, status_forcelist=[429, 500, 502, 503, 504],
                  allowed_methods=["GET"], respect_retry_after_header=True)
    client.mount("https://", HTTPAdapter(max_retries=retry))
    frames = {}
    statuses = {}
    provenance = {}
    try:
        for index, endpoint in enumerate(ENDPOINTS):
            if base_manifest is not None and endpoint not in refresh:
                statuses[endpoint] = base_manifest["http_status"][endpoint]
                for suffix in ("json", "parquet"):
                    source = base / f"{endpoint}.{suffix}"
                    if source.exists():
                        shutil.copyfile(source, temp / source.name)
                frames[endpoint] = pd.read_parquet(temp / f"{endpoint}.parquet") if base_manifest["rows"][endpoint] else pd.DataFrame()
                prior = base_manifest.get("endpoint_provenance", {}).get(endpoint)
                provenance[endpoint] = dict(prior) if prior else {"retrieved_at_utc": base_manifest["retrieved_at_utc"], "origin_snapshot": base.name}
                if provenance[endpoint]["origin_snapshot"] == "this_snapshot":
                    provenance[endpoint]["origin_snapshot"] = base.name
                continue
            if provenance:
                time.sleep(2.1)  # Conservative even when earlier endpoints were copied.
            response = client.get(f"https://api.openf1.org/v1/{endpoint}", params={"session_key": session_key}, timeout=(10, 90))
            statuses[endpoint] = response.status_code
            provenance[endpoint] = {"retrieved_at_utc": datetime.now(timezone.utc).isoformat(), "origin_snapshot": "this_snapshot"}
            # OpenF1 uses 404 for absent records; mandatory tables still fail below.
            if response.status_code == 404 and endpoint not in {"sessions", "laps"}:
                payload = []
            else:
                response.raise_for_status()
                payload = response.json()
            if not isinstance(payload, list):
                raise ValueError(f"Unexpected {endpoint} response")
            (temp / f"{endpoint}.json").write_bytes(response.content)
            frames[endpoint] = pd.DataFrame(payload)
            if not frames[endpoint].empty:
                frames[endpoint].to_parquet(temp / f"{endpoint}.parquet", index=False)
        if len(frames["sessions"]) != 1 or frames["sessions"].iloc[0]["session_type"] != "Race":
            raise ValueError("Expected exactly one race session")
        quality = lap_quality(frames["laps"])
        files = {p.name: {"sha256": hashlib.sha256(p.read_bytes()).hexdigest(), "bytes": p.stat().st_size}
                 for p in sorted(temp.iterdir())}
        manifest = {"schema_version": 1, "source": "OpenF1", "session_key": session_key,
                    "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
                    "request_parameters": {"session_key": session_key}, "endpoints": list(ENDPOINTS),
                    "rows": {name: len(frame) for name, frame in frames.items()}, "http_status": statuses, "files": files,
                    "endpoint_provenance": provenance,
                    "base_manifest_sha256": hashlib.sha256((base / "manifest.json").read_bytes()).hexdigest() if base else None,
                    "refreshed_endpoints": list(refresh) if base else list(ENDPOINTS),
                    "lap_quality": quality,
                    "limitations": ["Final historical records are not proof of point-in-time availability", "Empty optional tables have JSON only", "Review provider terms before redistribution"]}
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
    parser.add_argument("--session-key", type=int, default=7953)
    parser.add_argument("--output", type=Path, default=Path("data"))
    parser.add_argument("--reuse", action="store_true", help="Reuse latest verified complete snapshot; otherwise fetch")
    parser.add_argument("--base", type=Path, help="Verified prior snapshot for selective endpoint refresh")
    parser.add_argument("--refresh", nargs="+", choices=ENDPOINTS, default=[], help="Endpoints to refresh from the provider")
    args = parser.parse_args()
    print(capture(args.session_key, args.output, reuse=args.reuse, base=args.base, refresh=tuple(args.refresh)))


if __name__ == "__main__":
    main()
