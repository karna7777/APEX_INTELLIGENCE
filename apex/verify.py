"""Verify snapshot integrity and compare saved JSON with Parquet records."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import pandas as pd


def verify(path: Path) -> dict:
    manifest = json.loads((path / "manifest.json").read_text())
    for name, metadata in manifest["files"].items():
        if Path(name).name != name:
            raise ValueError(f"Invalid manifest file name: {name}")
        if hashlib.sha256((path / name).read_bytes()).hexdigest() != metadata["sha256"]:
            raise ValueError(f"Checksum mismatch: {name}")
    for endpoint, count in manifest["rows"].items():
        if Path(endpoint).name != endpoint or f"{endpoint}.json" not in manifest["files"]:
            raise ValueError(f"Missing or invalid endpoint file: {endpoint}")
        if count and f"{endpoint}.parquet" not in manifest["files"]:
            raise ValueError(f"Missing Parquet file in manifest: {endpoint}")
        if manifest["http_status"][endpoint] == 404:
            if count != 0:
                raise ValueError(f"404 endpoint has rows: {endpoint}")
            continue
        raw = json.loads((path / f"{endpoint}.json").read_text())
        if len(raw) != count:
            raise ValueError(f"Row count mismatch: {endpoint}")
        if count:
            expected = pd.DataFrame(raw)
            actual = pd.read_parquet(path / f"{endpoint}.parquet")
            expected_json = json.loads(expected.to_json(orient="records", double_precision=15))
            actual_json = json.loads(actual.to_json(orient="records", double_precision=15))
            if expected_json != actual_json:
                raise ValueError(f"JSON and Parquet differ: {endpoint}")
    return {"verified_files": len(manifest["files"]), "rows": manifest["rows"]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.snapshot), indent=2))


if __name__ == "__main__":
    main()
