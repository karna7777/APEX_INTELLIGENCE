# Telemetry alignment and resampling

Telemetry arrives at irregular timestamps, while many plots and sequence models expect observations on a regular grid. APEX's exploratory alignment uses a fixed UTC grid and selects the **most recent sample at or before** each grid time. This is called a backward as-of join or zero-order hold. It does not average or interpolate values, and it never uses a later observation to fill an earlier grid point.

For example, with samples at 1.10 s (speed 100) and 1.40 s (speed 110), the 1.25 s grid point receives 100, not 110. Its sample age is 0.15 s. If the allowed maximum age is 0.10 s, that grid point is left missing. A freshness limit avoids carrying an old reading across a long gap, but there is no universally correct limit: a tighter limit creates more missing values, and a looser one can hide changes.

The implementation in [align.py](../../apex/align.py) uses consecutive source lap-start timestamps to define half-open intervals `[start, next start)`. A sample from a previous lap is never carried into a later lap. A final lap without a next boundary and intervals spanning a missing lap number are excluded. The default exploratory configuration uses a 250 ms grid, a 500 ms maximum age, and flags grid points within 1 second of either boundary. The guard is a **chosen sensitivity margin**, not a measured error bound or guarantee that other points are correctly assigned.

Lap starts are approximate. Further, using the next lap start to assign membership is retrospective: it cannot establish that a live system knew the final lap boundary or the final source values at that time. Treat aligned data as an exploratory artifact, not a leakage-safe training dataset. Brake and gear/DRS are state-like channels; the procedure preserves observed values rather than creating physically meaningless fractional states. Sampled throttle and speed are also held rather than interpolated here. No signal is interpreted as true continuous vehicle behaviour.

## Pilot and questions

In the two-minute Bahrain sample, the 477 grid points include partial laps 4 and 6 and lap 5. A 250 ms maximum sample age leaves 79 points without a valid sample; 500 ms leaves 9; 1,000 ms leaves 1. Sixteen grid points are within the chosen boundary guard. These counts describe only this window and depend on the grid, source data, and thresholds. They do not validate physical alignment.

Useful interview questions: Why can linear interpolation leak future information? Why does holding a brake state through a gap misrepresent an event? Why does grouping train/test by race prevent overlapping windows from leaking? How would you evaluate sensitivity to an unknown lap-boundary error? Why should an estimate of boundary uncertainty come from independent evidence rather than an arbitrary margin?
