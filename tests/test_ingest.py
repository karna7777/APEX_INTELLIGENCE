import pandas as pd
import pytest

from apex.ingest import quality_report


def test_quality_report_exposes_duplicates_and_missing_values():
    laps = pd.DataFrame({"DriverNumber": ["1", "1", "2"], "LapNumber": [1, 1, 2],
                         "LapTime": pd.to_timedelta([90, None, -1], unit="s"),
                         "Compound": ["SOFT", None, "HARD"]})
    result = quality_report(laps)
    assert result["duplicate_key_rows"] == 2
    assert result["missing_lap_time"] == 1
    assert result["nonpositive_lap_time"] == 1
    assert result["compound_counts"]["UNKNOWN"] == 1


def test_rejects_empty_and_missing_schema():
    with pytest.raises(ValueError, match="Missing required"):
        quality_report(pd.DataFrame({"LapNumber": [1]}))
    with pytest.raises(ValueError, match="No laps"):
        quality_report(pd.DataFrame(columns=["DriverNumber", "LapNumber", "LapTime"]))
