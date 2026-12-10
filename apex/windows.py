"""Capture matched five-minute windows from six development races."""
import json
import time
from pathlib import Path

import pandas as pd
from apex.telemetry import capture


def main(cfg=None):
    cfg = cfg or json.loads(Path("configs/screened_v1.json").read_text())
    for key in cfg["development"][:6]:
        base = Path(cfg["sources"][str(key)][0])
        laps = pd.read_parquet(base/"laps.parquet")
        origin = pd.Timestamp(laps.loc[(laps.driver_number == 1) & (laps.lap_number == 5),"date_start"].item())
        for driver in (1,11):
            start,end = [t.isoformat().replace("+00:00","Z") for t in (origin,origin+pd.Timedelta(minutes=5))]
            match = dict(session_key=key,driver_number=driver,**{"date>":start,"date<":end})
            if any(json.loads(p.read_text())["request_parameters"] == match for p in
                   Path("data/raw/openf1_telemetry").glob(f"{key}-{driver}-*/manifest.json")):
                continue
            print(capture(key,driver,start,end,Path("data")),flush=True)
            time.sleep(2.1)


if __name__ == "__main__":
    main()
