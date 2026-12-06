# Data feasibility and source register

Reviewed 5 December 2026 against provider documentation. This is a documentation review, not a live query or independent verification of any session. Coverage statements are provider-level availability, not a guarantee of completeness or retrospective field availability for each event.

| Source | Documented fields and coverage | Access, rights and limits | Proposed role |
|---|---|---|---|
| [FastF1 data reference](https://github.com/theOehrly/Fast-F1/blob/main/docs/data_reference/index.rst) | Timing, sectors, pits, tyre information, track/session status, race control, speed/RPM/gear/position; timing and telemetry generally from 2018; older schedules/results available through its historical backend. The reference itself says it is incomplete. | [Software licence](https://github.com/theOehrly/Fast-F1/blob/main/LICENSE) applies to code, not automatically to upstream data. Confirm source terms, redistribution and hosting rights before publishing. Its request cache and rate limits must be respected. | Primary candidate for a small race sample, then multi-season timing. |
| [OpenF1 endpoint documentation](https://openf1.org/docs/) | Historical sessions from 2023; laps/sectors, car data, positions, pit, stints, weather, race control and more. Car sampling is about 3.7 Hz; lap start is approximate; race mini-segments unavailable. Pit stationary duration is documented from 2024 US GP onward, with some delays. | [Provider access and terms](https://openf1.org/) describe free unauthenticated historical access for personal use, 3 requests/s and 30/min; live access paid. Provider describes educational, research and non-commercial fan use; contact for other uses. Terms and limits may change. | Optional cross-check or supplement after an explicit identity/timestamp mapping and rights review. |
| [Jolpica-F1](https://github.com/jolpica/jolpica-f1) | Historical structured results, schedules, standings, lap and pit endpoints where available; breadth varies by era. Not a telemetry source. | [Terms](https://github.com/jolpica/jolpica-f1/blob/main/TERMS.md) specify CC BY-NC-SA 4.0 data, non-commercial use and contact for commercial use. [Limits](https://github.com/jolpica/jolpica-f1/blob/main/docs/rate_limits.md) currently state unauthenticated 4/s and 500/hour; can change. | Optional schedule/results cross-check; do not silently merge licensing obligations. |

Other historical datasets are not selected without a documented origin, licence and coverage audit. FastF1 is an interface to upstream sources; its repository licence is not proof of data redistribution rights. Even permitted personal analysis does not automatically authorise publishing datasets, media or trademarks. No legal conclusion is claimed here.

## Field audit for Phase 1

| Category | Candidate fields and units | Availability/quality question |
|---|---|---|
| Identifiers | season, event, session, driver, team, circuit | Stable keys, duplicate rows, substitutions and naming across sources? |
| Lap timing | lap number, lap/sector time in seconds, pit in/out times, track status, accuracy flag | Missing/late corrections, lap boundaries, eligibility and time of publication? |
| Tyres | compound, stint, tyre age in laps | Is starting tyre age known or estimated? Is stint end only known retrospectively? Never use final stint end at cutoff. |
| Weather | air/track temperature °C, humidity, rainfall, wind | Sampling, missingness and age at cutoff; use last available observation only, subject to delivery delay. |
| Telemetry | speed km/h, throttle %, brake state, RPM, gear, DRS, position | Sampling jitter, time alignment, missingness, channel meanings and interpolation; no brake pressure implied. |
| Context | flags, race control, position, intervals | Timestamp semantics and update delay; status for the future lap is not known at cutoff. |
| Pit | pit-in/out and lane/stop duration seconds | Distinguish stationary stop from total incremental pit loss; availability varies. |

No public-source claim here establishes tyre wear, fuel mass, internal temperatures or vehicle health. Some channels are sampled or reconstructed and must not be treated as continuous truth. DRS encoding, track maps and signal units require source-specific audit. Data can be corrected after a session; final data may not reproduce what an engineer knew during it.

## Ingestion protocol and pilot

Choose one completed dry race with multiple compounds and sufficient laps, such as 2023 Bahrain race, as a **candidate**, not an asserted-quality sample. Check that it is available before proceeding. Retrieve laps, timing, weather and metadata first; telemetry for a small driver/lap subset only. Cache requests, respect provider limits, use bounded exponential backoff for 429/transient errors with Retry-After where present, and fail visibly on persistent errors. Write atomic snapshots and a manifest with request parameters, timestamps, version, checksums, row counts and rights notes. Idempotence means identical source snapshots yield identical canonical logical content; updated upstream records generate a new snapshot.

Report row counts, missingness, duplicate keys, invalid units/ranges, timestamp monotonicity, lap gaps, coverage by driver/compound and explicit quarantines. Compare raw and cleaned distributions; do not remove slow laps simply because they are slow. Document source-specific clock offsets and as-of join tolerances. Verify sampled rows manually. No representative test or session field availability has yet been measured.

## Rights and practical gates

Recheck current terms and data availability before automated multi-season retrieval, public sharing or commercial use; preserve attribution and licence obligations. Store raw data locally unless redistribution rights are established. FastF1's apparent access does not establish that all sources can be redistributed. The project is unofficial and must not imply F1 endorsement. Avoid relying on team radio recordings or images without separate rights assessment.
