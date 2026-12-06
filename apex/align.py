"""Retrospective, causal-within-lap telemetry alignment for exploratory analysis."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile

import pandas as pd

VERSION = "2"
SIGNALS = ["speed", "throttle", "brake", "rpm", "n_gear", "drs"]


def align(laps: pd.DataFrame, telemetry: pd.DataFrame, *, session: int, driver: int,
          frequency_ms: int = 250, max_age_ms: int = 500, boundary_guard_ms: int = 1000) -> pd.DataFrame:
    """Align on a fixed UTC grid using past samples only and no cross-lap carry.

    Lap ends come from the next recorded lap start, so membership is retrospective.
    The boundary guard is an explicit sensitivity assumption, not a confidence bound.
    """
    if not 1 <= frequency_ms <= 60000 or not 0 <= max_age_ms <= 60000 or not 0 <= boundary_guard_ms <= 60000:
        raise ValueError("Invalid frequency, maximum age, or boundary guard")
    required_laps = {"session_key", "driver_number", "lap_number", "date_start", "quality_quarantine"}
    required_telemetry = {"session_key", "driver_number", "date", *SIGNALS}
    if required_laps - set(laps) or required_telemetry - set(telemetry):
        raise ValueError("Missing required lap or telemetry columns")
    if laps.empty or telemetry.empty:
        raise ValueError("Lap and telemetry inputs must not be empty")
    if not ((telemetry.session_key == session) & (telemetry.driver_number == driver)).all():
        raise ValueError("Telemetry has mixed or incorrect session/driver")
    selected = laps[(laps.session_key == session) & (laps.driver_number == driver)].copy()
    if selected.empty or selected.quality_quarantine.isna().any() or selected.quality_quarantine.any():
        raise ValueError("No matching laps or matching laps are quarantined")
    selected["date_start"] = pd.to_datetime(selected.date_start, utc=True, format="ISO8601", errors="coerce")
    selected["lap_number"] = pd.to_numeric(selected.lap_number, errors="coerce")
    if selected[["date_start", "lap_number"]].isna().any().any() or selected.lap_number.duplicated().any():
        raise ValueError("Missing or duplicate lap number/start")
    selected = selected.sort_values("lap_number")
    if (selected.date_start.diff().dropna() <= pd.Timedelta(0, unit="s")).any():
        raise ValueError("Lap starts are not strictly increasing")
    selected["lap_end"] = selected.date_start.shift(-1)
    selected["next_lap"] = selected.lap_number.shift(-1)
    # A missing lap must not be silently absorbed into its predecessor.
    intervals = selected[selected.next_lap == selected.lap_number + 1].copy()
    if intervals.empty:
        raise ValueError("No consecutive lap boundaries available")
    telemetry = telemetry.copy()
    telemetry["sample_time"] = pd.to_datetime(telemetry.date, utc=True, format="ISO8601", errors="coerce")
    if telemetry.sample_time.isna().any() or telemetry.sample_time.duplicated().any():
        raise ValueError("Invalid or duplicate telemetry timestamps")
    telemetry = telemetry.sort_values("sample_time")
    freq = pd.Timedelta(frequency_ms, unit="ms")
    grid = pd.date_range(telemetry.sample_time.min().ceil(freq), telemetry.sample_time.max().floor(freq), freq=freq)
    if grid.empty:
        raise ValueError("No grid points within telemetry coverage")
    targets = pd.DataFrame({"grid_time": grid})
    bounds = intervals[["date_start", "lap_end", "lap_number"]].sort_values("date_start")
    targets = pd.merge_asof(targets, bounds, left_on="grid_time", right_on="date_start", direction="backward")
    targets = targets[targets.lap_end.notna() & (targets.grid_time < targets.lap_end)].copy()
    if targets.empty:
        raise ValueError("No grid points overlap complete consecutive lap intervals")
    sample_bounds = pd.merge_asof(telemetry, bounds, left_on="sample_time", right_on="date_start", direction="backward")
    sample_bounds = sample_bounds[sample_bounds.lap_end.notna() & (sample_bounds.sample_time < sample_bounds.lap_end)]
    sample_bounds = sample_bounds.rename(columns={"lap_number": "sample_lap"})
    result = pd.merge_asof(targets.sort_values("grid_time"), sample_bounds[["sample_time", "sample_lap", *SIGNALS]].sort_values("sample_time"),
                           left_on="grid_time", right_on="sample_time", direction="backward",
                           tolerance=pd.Timedelta(max_age_ms, unit="ms"))
    valid = result.sample_lap.eq(result.lap_number)
    result.loc[~valid, ["sample_time", "sample_lap", *SIGNALS]] = None
    result["sample_age_ms"] = (result.grid_time - result.sample_time).dt.total_seconds() * 1000
    guard = pd.Timedelta(boundary_guard_ms, unit="ms")
    result["near_approximate_boundary"] = ((result.grid_time - result.date_start < guard) | (result.lap_end - result.grid_time <= guard))
    result["sample_available"] = valid
    result.insert(0, "driver_number", driver)
    result.insert(0, "session_key", session)
    return result.reset_index(drop=True)


def run(interim: Path, telemetry: Path, output: Path, *, frequency_ms: int, max_age_ms: int, boundary_guard_ms: int) -> Path:
    interim_manifest_bytes = (interim / "manifest.json").read_bytes()
    telemetry_manifest_bytes = (telemetry / "manifest.json").read_bytes()
    im = json.loads(interim_manifest_bytes)
    tm = json.loads(telemetry_manifest_bytes)
    def check(path: Path, expected: str) -> None:
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Checksum mismatch: {path}")
    check(interim / "laps.parquet", im["laps_sha256"])
    for name, digest in tm["files_sha256"].items():
        check(telemetry / name, digest)
    params = tm["request_parameters"]
    session, driver = int(params["session_key"]), int(params["driver_number"])
    if im["session_key"] != session:
        raise ValueError("Lap and telemetry sessions differ")
    result = align(pd.read_parquet(interim / "laps.parquet"), pd.read_parquet(telemetry / "car_data.parquet"),
                   session=session, driver=driver, frequency_ms=frequency_ms, max_age_ms=max_age_ms, boundary_guard_ms=boundary_guard_ms)
    config = {"version": VERSION, "interim_manifest_sha256": hashlib.sha256(interim_manifest_bytes).hexdigest(),
              "telemetry_manifest_sha256": hashlib.sha256(telemetry_manifest_bytes).hexdigest(),
              "frequency_ms": frequency_ms, "max_age_ms": max_age_ms, "boundary_guard_ms": boundary_guard_ms}
    identity = hashlib.sha256(json.dumps(config, sort_keys=True).encode()).hexdigest()
    root = output / "interim" / "telemetry_aligned"
    root.mkdir(parents=True, exist_ok=True)
    dest = root / f"{session}-{driver}-{identity[:16]}"
    if dest.exists():
        existing = json.loads((dest / "manifest.json").read_text())
        check(dest / "aligned.parquet", existing["sha256"])
        if existing["config"] != config:
            raise ValueError("Existing output config mismatch")
        return dest
    temp = Path(tempfile.mkdtemp(prefix=".align-", dir=root))
    try:
        result.to_parquet(temp / "aligned.parquet", index=False)
        manifest = {"config": config, "sha256": hashlib.sha256((temp / "aligned.parquet").read_bytes()).hexdigest(),
                    "rows": len(result), "available_rows": int(result.sample_available.sum()),
                    "near_boundary_rows": int(result.near_approximate_boundary.sum()),
                    "lap_counts": {str(k): int(v) for k, v in result.lap_number.value_counts().sort_index().items()},
                    "limitations": ["Retrospective membership uses next lap start", "Boundary guard is not an error bound", "No interpolation or model-ready features"]}
        (temp / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
        temp.rename(dest)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True)
        raise
    return dest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("interim", type=Path)
    parser.add_argument("telemetry", type=Path)
    parser.add_argument("--output", type=Path, default=Path("data"))
    parser.add_argument("--frequency-ms", type=int, default=250)
    parser.add_argument("--max-age-ms", type=int, default=500)
    parser.add_argument("--boundary-guard-ms", type=int, default=1000)
    args = parser.parse_args()
    print(run(args.interim, args.telemetry, args.output, frequency_ms=args.frequency_ms,
              max_age_ms=args.max_age_ms, boundary_guard_ms=args.boundary_guard_ms))


if __name__ == "__main__":
    main()
