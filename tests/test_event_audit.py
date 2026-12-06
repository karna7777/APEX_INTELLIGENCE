import pandas as pd
from apex.event_audit import compare, timestamp_offsets


def test_comparison_reports_overlapping_and_unmatched_counts():
    pit = pd.DataFrame({"driver_number": [1, 1, 2], "lap_number": [5, 8, 2], "date": ["t1", "t2", None]})
    stints = pd.DataFrame({"driver_number": [1, 1, 1], "lap_start": [5, 6, 9]})
    report = compare(pit, stints)
    assert report == {"pit_records": 3, "matches_same_lap": 1, "matches_next_lap": 2,
                      "matches_both": 1, "matches_neither": 1, "missing_pit_timestamps": 1}


def test_timestamp_offsets_accepts_mixed_precision_and_matches_driver():
    pit = pd.DataFrame({"driver_number": [1, 1], "lap_number": [4, 5],
                        "date": ["2023-01-01T00:00:06Z", "2023-01-01T00:00:11.500Z"]})
    laps = pd.DataFrame({"driver_number": [1, 1], "lap_number": [5, 6],
                         "date_start": ["2023-01-01T00:00:05.000Z", "2023-01-01T00:00:10Z"]})
    assert timestamp_offsets(pit, laps) == {"matched_records": 2, "pit_lap_minus_last_started_lap": {"-1": 2}}
