# OpenF1 race-session inventory

Captured 6 December 2026 from OpenF1's `sessions` endpoint, filtered for `session_name=Race`. This is a listing of candidate sessions, not a quality audit or a dataset split. Local snapshot: `data/raw/openf1_inventory/2023-2024-2025-20261206T113237517761Z-b859b54d/`. It contains provider JSON for each year, a filtered Parquet table, request parameters and SHA-256 hashes. Local data is excluded from Git. The cutoff is the UTC capture time. Only entries with a parseable start and end, an end after the start and before capture, a known non-cancelled status, and race session type/name are included.

| Season | Completed race sessions in this response | Distinct source circuit keys |
|---|---:|---:|
| 2023 | 22 | 22 |
| 2024 | 24 | 24 |
| 2025 | 24 | 24 |
| Total | 70 | Not calculated across seasons |

The provider returned 71 records in total. The 2023 Imola entry (session 9086) was marked cancelled and excluded. Summary exclusion categories can overlap. These are counts in the captured provider responses, not independently verified official race counts. Circuit keys and names need mapping and layout/version checks before unseen-circuit studies; the same name does not prove equivalent track layout.

The listing does not establish the availability, quality or historical publication time of laps, tyres, pit data, weather or telemetry. The Bahrain pilot is the only race with a captured and examined lap dataset so far. Before selecting a sample for modelling, obtain an appropriately scoped multi-race coverage report, document collection decisions and exclusions, and preserve a chronologically later test set. No races have been assigned to train, validation, calibration or test.

Recreate a fresh inventory with `.venv/bin/python -m apex.inventory --years 2023 2024 2025`. This performs one request per season, may return updated results, and creates a new snapshot. Results and terms can change. Do not commit or redistribute provider data without a rights review. OpenF1 describes historical access and non-commercial/research use on its [site](https://openf1.org/), and documents session fields in its [API documentation](https://openf1.org/docs/).
