"""Read-only historical context. No values from here enter the forecast."""
import json
from pathlib import Path
from apex.benchmark import digest


def context(root: Path, local: bool, session: int):
    lock = root / ("data/local-release.json" if local else "configs/screened_v3.json")
    location, expected = json.loads(lock.read_text())["sources"][str(session)]
    base = root / location
    manifest = base / "manifest.json"
    if digest(manifest) != expected:
        raise ValueError("Snapshot manifest changed")
    files = json.loads(manifest.read_text())["files"]

    def rows(name, fields):
        path = base / (name + ".json")
        if digest(path) != files[path.name]["sha256"]:
            raise ValueError("Snapshot content changed")
        return [{k: row.get(k) for k in fields.split()} for row in json.loads(path.read_text())]

    control = rows("race_control", "lap_number category flag message date")
    return dict(
        drivers=rows("drivers", "driver_number first_name last_name team_name name_acronym"),
        stints=rows("stints", "driver_number lap_start lap_end compound"),
        pits=rows("pit", "driver_number lap_number lane_duration"),
        events=[e for e in control if e["category"] == "SafetyCar" or e["flag"] in ("RED", "CHEQUERED")],
    )
