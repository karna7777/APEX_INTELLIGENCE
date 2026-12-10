"""Retrospective three-lap stay-out sensitivity on consecutive screened targets."""
import json
import numpy as np
from apex.api import records
from apex.forecast import metrics
from apex.strategy import compare


def run():
    f = records("screened-v1/predictions.parquet").sort_values(["session_key","driver_number","lap_number"])
    groups = f.groupby(["session_key","driver_number"])
    eligible = (groups.lap_number.shift(-2)==f.lap_number+2)
    actual = (f.target+groups.target.shift(-1)+groups.target.shift(-2))[eligible]
    initial = f.prediction[eligible]
    # The deterministic stay-out equation equals three times initial pace plus three wear increments.
    results = {}
    for wear in (0.,.12,.25):
        assert np.isclose(compare(90,3,wear,0,0,0)["rows"][0]["seconds"],270+3*wear)
        results[str(wear)] = metrics(actual,3*initial+3*wear)
    return dict(scope="Post-test descriptive sensitivity. Overlapping screened triples, no observed alternative stops or legality validation.",
                races=int(f.loc[eligible,"session_key"].nunique()),wear_seconds_per_lap=results,
                repeat_latest=metrics(actual,3*f.last_lap[eligible]))


if __name__ == "__main__":
    print(json.dumps(run(),indent=2))
