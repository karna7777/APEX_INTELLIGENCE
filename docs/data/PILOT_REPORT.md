# Phase 1 pilot findings

Captured 5 December 2026: OpenF1 2023 Bahrain race, session key 7953, meeting 1141. Local snapshot: `data/raw/openf1/7953-20261205T124017109003Z-8ebc7f43`. The snapshot contains source JSON, Parquet translations, SHA-256 checksums, request/status metadata and a quality summary. It is excluded from Git; rights to redistribute upstream data are not established. Times in the source are UTC; the provider documents lap starts as approximate.

## Observations

| Table | Rows | HTTP status |
|---|---:|---:|
| Session | 1 | 200 |
| Drivers | 20 | 200 |
| Laps | 1,058 | 200 |
| Stints | 70 | 200 |
| Weather | 161 | 200 |
| Race control | 75 | 200 |
| Pit | 0 | 404 |

Lap keys `(driver_number, lap_number)` have zero duplicates and zero nulls in this snapshot. Three lap durations are null; 259 first intermediate speeds and 156 speed-trap values are null. No nonpositive lap durations were found. Observed non-null lap durations range from 93.996 to 138.694 seconds; these are descriptive, not a filter or quality guarantee. Driver lap counts vary; do not assume each driver completed all race laps. DuckDB read the Parquet file and returned the same 1,058 rows. Arrow reported restricted `sysctl` warnings in the sandbox, but the query succeeded.

## Data dictionary, initial source fields

| Field | Meaning / type | Caveat |
|---|---|---|
| `session_key`, `meeting_key`, `driver_number`, `lap_number` | Source identifiers and lap sequence | Driver number is scoped to a season; verify cross-source identity. |
| `date_start` | Approximate UTC lap start | Not a verified publication timestamp or precise synchronisation boundary. |
| `lap_duration`, `duration_sector_1/2/3` | Seconds, nullable | Final historical values may have been revised; missingness is not imputed. |
| `i1_speed`, `i2_speed`, `st_speed` | Speed in km/h, nullable | Substantial missingness for some fields. |
| `is_pit_out_lap` | Source pit-out indicator | Does not replace a complete pit-event table. |
| `segments_sector_1/2/3` | Source mini-sector arrays | Race mini-sector availability/meaning requires audit. |
| Stint compound, start/end and age | Retrospective stint records | End lap is future knowledge at a forecast cutoff; age is not physical wear. |
| Weather and race-control timestamps | Timestamped contextual records | Availability latency and as-of join rules remain unverified. |

Source fields and definitions: [OpenF1 documentation](https://openf1.org/docs/). A complete column-level dictionary and time-alignment audit remain to be done.

## Source decision and open work

FastF1 3.10.0 retrieved the event schedule and driver list but timing, weather and race control failed while the library reported absent F1 account credentials. It did not produce a usable snapshot. No credentials were requested or stored. OpenF1 is therefore the current pilot source, with different coverage and terms. A 404 for this race's pit endpoint is recorded as absence, not evidence that no pit stops occurred.

Offline verification checked all 13 recorded files and found logical equality between the nonempty JSON and Parquet tables. This checks local consistency, not whether upstream records are accurate or complete. This is one session and cannot support generalisation or model evaluation. No model-ready dataset has been asserted.

## Follow-up audit — 6 December 2026

The interim normalizer preserves all 1,058 laps and adds explicit quarantine and missingness flags. In this snapshot it reports zero quarantined rows, zero internal lap-number gaps per driver, zero non-increasing lap-start times and three missing durations. A repeated run reused the same verified output. This check cannot detect laps missing before the first or after the last observed lap, or validate source timestamps against independent timing.

The 70 stint records have no nulls in the stored columns: 35 soft, 34 hard and one medium. The 161 weather timestamps run from 14:01:47.286 to 16:41:47.909 UTC in increasing order with no duplicate timestamp. The 75 race-control records include two repeated timestamps; these can represent simultaneous messages and must not be deduplicated by timestamp alone. These are descriptive observations, not proof of complete or timely publication.

A separately captured two-minute car-data window for driver 1 from 15:10–15:12 UTC contains 446 records, zero duplicate timestamps, no missing recorded fields and no backwards timestamps. The median sample interval was 0.24 seconds and the maximum gap was 1.161 seconds. Driver 1's source lap starts in this window are 15:10:11.852 (lap 5) and 15:11:49.866 (lap 6). Lap boundaries are approximate, so these timestamps support only a preliminary comparison: assigning samples near boundaries to laps, interpolating channels and estimating alignment error remain unvalidated. Brake is a state value, not brake pressure. No conclusions about driver skill or vehicle health follow.

The local `--reuse` option avoids new requests when a verified matching snapshot exists, but it does not detect upstream updates, implement endpoint-level incremental refresh or a shared rate limiter. The single-session study remains insufficient for forecasting. Broader quality and provenance checks, source availability and rights review, and a multi-race inventory are needed before selecting splits. No model-ready data or trained model exists.

## Alignment experiment

The exploratory alignment uses consecutive approximate lap starts and backward-only sample selection on a 250 ms UTC grid. Values older than the configured maximum age are missing; observations never carry across lap boundaries. The last lap or a span with missing consecutive boundaries is not assigned. The output identifies grid points within a configurable boundary guard; the default 1-second guard is an assumption, not an empirically measured accuracy interval. Because the next lap start is used to define the current lap end, this is retrospective segmentation and is not a point-in-time feature pipeline.

For the saved sample, 477 grid points fall within known consecutive lap intervals: 46 in lap 4, 392 in lap 5, and 39 in lap 6. With a 500 ms maximum age, 468 points have a sample and 9 are missing; 16 points lie in the 1-second boundary guard. At 250 ms, 398 points have a sample; at 1,000 ms, 476 do. The resulting trade-off is specific to this small window and says nothing about alignment accuracy against ground truth. No interpolation, spatial alignment, availability-delay validation or uncertainty measurement has been performed. See [the learning guide](../learning/TELEMETRY_ALIGNMENT.md).
