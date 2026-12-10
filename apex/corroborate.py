"""Audit screened targets against separate Jolpica pit records, never used for fitting."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import time

import pandas as pd
import requests

from apex.benchmark import digest

ROOT = Path("data/raw/jolpica-2026")


ROUNDS = {2: [12,13,14,15,17,18], 3: [21,22,23]}

def fetch(version):
    ROOT.mkdir(parents=True, exist_ok=True)
    for number in ROUNDS[version]:
        for endpoint in ("results","pitstops"):
            path = ROOT/f"{number}-{endpoint}.json"
            if path.exists():
                continue
            url = f"https://api.jolpi.ca/ergast/f1/2026/{number}/{endpoint}/"
            response = requests.get(url,params={"limit":100},timeout=45)
            response.raise_for_status()
            payload = response.json()["MRData"]
            if int(payload["total"])>int(payload["limit"]) or not payload["RaceTable"]["Races"]:
                raise ValueError(f"Incomplete response for {url}")
            path.write_bytes(response.content)
            path.with_suffix(".meta").write_text(json.dumps(dict(url=response.url,
                retrieved=datetime.now(timezone.utc).isoformat(),sha256=digest(path))))
            time.sleep(2)


def audit(version):
    base = Path(f"data/experiments/screened-v{version}")
    r = json.loads((base/"report.json").read_text())
    data = pd.read_parquet(base/"predictions.parquet")
    output = {}
    for number in ROUNDS[version]:
        hashes = {}
        def read(endpoint):
            path = ROOT/f"{number}-{endpoint}.json"
            hashes[endpoint] = digest(path)
            if hashes[endpoint] != json.loads(path.with_suffix(".meta").read_text())["sha256"]:
                raise ValueError("Changed source")
            race, = json.loads(path.read_text())["MRData"]["RaceTable"]["Races"]
            if int(race["round"])!=number or race["season"]!="2026":
                raise ValueError("Race mismatch")
            return race
        result, stops = read("results"),read("pitstops")
        if result["date"]!=stops["date"]:
            raise ValueError("Event mismatch")
        key, = [k for k in r["by_race"] if r["audit"][k]["date"]==result["date"]]
        drivers = {x["Driver"]["driverId"]:int(x["number"]) for x in result["Results"]}
        pits = {(drivers[x["driverId"]],int(x["lap"])) for x in stops["PitStops"]}
        g = data[data.session_key==int(key)]
        if not set(g.driver_number)<=set(drivers.values()):
            raise ValueError("Unmapped driver")
        conflicts = sum((x.driver_number,x.lap_number+1) in pits or
                        (x.driver_number,x.lap_number) in pits for x in g.itertuples())
        output[key] = dict(round=number,targets=len(g),pit_driver_laps=len(pits),
                           pit_or_following_lap_overlaps=conflicts,sha256=hashes)
    print(json.dumps(output,indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch",action="store_true")
    parser.add_argument("--version",type=int,choices=ROUNDS,default=3)
    args = parser.parse_args()
    if args.fetch:
        fetch(args.version)
    else:
        audit(args.version)
