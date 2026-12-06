# Pit and stint alignment audit

This audit compares `(driver_number, pit.lap_number)` with the same driver's stint-start lap and with one lap before a stint start. It uses the verified 16 exploratory snapshots; run `.venv/bin/python -m apex.event_audit configs/phase2_exploratory_split.json` to reproduce the counts. It is a comparison of two provider fields, not independent ground truth. The sets can overlap when consecutive stint starts exist, so same-lap and next-lap matches must not be added together.

| Race | Pit records | Same-lap stint-start match | Next-lap stint-start match | Both | Neither |
|---|---:|---:|---:|---:|
| 2023 Spielberg | 63 | 4 | 63 | 4 | 0 |
| 2025 Melbourne | 82 | 80 | 34 | 34 | 2 |
| 2025 Monaco | 40 | 39 | 0 | 0 | 1 |
| 2025 Monza | 19 | 0 | 19 | 0 | 0 |

Bahrain and Miami 2023 have no pit rows in the captured responses (HTTP 404). The differences in the table show that one fixed offset cannot be assumed across these snapshots. They do not establish which source field is correct, whether a driver made multiple trips without a tyre change, or whether the semantics changed. Stint end and start records are retrospective and may not have been known when a live prediction was made. Further timestamp-level and source documentation checks, including laps where both or neither rule matches, are needed before a reliable non-pit target label can be claimed.

As a separate timestamp comparison, all 618 pit records in the 14 available pit tables matched a last-recorded same-driver lap-start timestamp whose lap number was one greater than the pit record's lap number. This backward as-of comparison does not assert exact lap membership: lap starts are approximate, and the comparison can span missing starts. It suggests a possible way to investigate the offset, but does not resolve the inconsistencies against stint starts or establish the physical pit entry and exit times.

During this audit, mixed ISO timestamp precision exposed a parser problem: for 2023 Spielberg the old normalization parser turned one valid timestamp into missing (three parsed missing values versus two source nulls). Normalization and alignment now use explicit ISO-8601 parsing with bumped artifact versions. The previously reported Bahrain normalized and aligned tables were compared across versions and are identical; the exploratory forecasting experiment used lap durations, not these timestamp-derived tables, so its recorded metrics were not recalculated. The inventory was also rechecked against its raw response and retained the same 70 sessions.

Race-control messages also need a conservative state-machine audit: a yellow sector, safety-car deployment and subsequent clear/green are distinct events, and absence of a message is not proof that a lap was green. Approximate lap starts complicate interval matching. These issues are why the existing [experiment](../research/EXPLORATORY_FORECAST_V1.md) deliberately retains all timed laps and is not a clean-pace benchmark.
