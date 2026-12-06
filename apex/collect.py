"""Collect a declared session list serially, recording successes and failures."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import time

from apex.openf1 import capture


def collect(config: Path, output: Path) -> int:
    sessions = json.loads(config.read_text())["sessions"]
    if not sessions or len(sessions) != len(set(sessions)) or not all(isinstance(x, int) and x > 0 for x in sessions):
        raise ValueError("Expected unique positive session keys")
    results = []
    for index, session in enumerate(sessions):
        if index:
            time.sleep(2.1)
        try:
            path = capture(session, output, reuse=True)
            results.append({"session_key": session, "snapshot": str(path), "error": None})
            print(f"{session}: {path}", flush=True)
        except Exception as exc:
            results.append({"session_key": session, "snapshot": None, "error": f"{type(exc).__name__}: {exc}"})
            print(f"{session}: FAILED {type(exc).__name__}: {exc}", flush=True)
    directory = output / "reports"
    directory.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    report = directory / f"collection-{stamp}.json"
    report.write_text(json.dumps({"config": str(config), "results": results}, indent=2) + "\n")
    print(f"report: {report}", flush=True)
    return int(any(item["error"] for item in results))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path)
    parser.add_argument("--output", type=Path, default=Path("data"))
    args = parser.parse_args()
    raise SystemExit(collect(args.config, args.output))


if __name__ == "__main__":
    main()
