# Product audit and direction

The original eight-view workflow passed its desktop and mobile smoke test. The old web/app.js mixed navigation, rendering, global selections and async requests. The sidebar consumed horizontal chart space and collapsed into an easily missed scrolling strip. The race handoff kept a driver but lost the lap. Charts used fixed-size labels, individual cursors and similar line treatments regardless of meaning. Replay had no transport. Research evidence and strategy assumptions were hard to find during investigation.

Retain the Python contracts, locked experiments, native SVG, accessible form controls, motorsport identity and the forecast-to-strategy handoff. Replace the shell, chart interaction and per-page state. Separate modules suffice for the small historical payloads. A framework migration would add build and deployment complexity. The local 21st CLI required sign-in for catalog access. The references below use the original project and its data contracts.

## Three composition studies

```
Circuit atlas             Timing wall               Race programme
┌─────────────┬───────┐   ┌─────────────────────┐   ┌─────────────────────┐
│             │sector │   │ session / commands  │   │ workspace navigation│
│ circuit     ├───────┤   ├─────┬───────────────┤   ├─────────────────────┤
│ geometry    │driver │   │time │ stacked traces│   │ event title   car   │
│             │detail │   │tower│               │   ├─────────────┬───────┤
├─────────────┴───────┤   │     ├───────────────┤   │ pace trace  │lap    │
│ corner navigation   │   │     │ event log     │   │ lap scrubber│detail │
└─────────────────────┘   └─────┴───────────────┘   └─────────────┴───────┘
```

The atlas best supports spatial exploration. The original telemetry windows have no trustworthy corner coordinates, and a map would need a keyboard alternative. The timing wall favours simultaneous comparisons, but its dense panes compete on narrow screens and can suggest a live feed. The race programme gives the historical event prominence and moves the user directly into an inspectable lap. Its artwork costs vertical space, so it appears only on Mission Control and adapts on mobile.

## Selected design

A horizontal workspace bar and contextual engineer replace the permanent rail. The event opening uses original illustrative car art, a compressed italic display face, warm white on carbon and a single vermilion action colour. The first entrance is a brief, dismissible inline reveal. No loading theatre or blocked content. Measured traces are solid, forecasts dashed, uncertainty shaded and alternate comparisons separately labelled. Tabular numerals, hairline separators and open layouts keep units close to values.

The signature interaction is a shared lap cursor. Inspect a scored point, advance through the original lap numbers, compare another driver on that lap, then carry the three actual preceding times into a forecast. Gaps stay visible. The engineer reads the same selection. Telemetry uses its own shared five-second clock because the races differ. Strategy uses stint lengths and paired time differences. Research uses an editorial report. No map, position marker, sector alignment or continuous race animation is inferred from missing evidence.

## Verification

Chrome exercised eight views at 390, 820 and 1440 pixels. Checks covered playback, keyboard navigation through empty laps, comparison drivers, zoomed telemetry cursors, detector switching, forecast inputs and a submitted strategy. The selected replay row reproduced the stored model prediction to the displayed precision. Reduced motion was enabled for the phone check. Axe reported zero violations for its WCAG 2 A/AA and 2.1 AA rule sets across the 24 inspected states.

The initial local resource transfer measured about 551 kB in the browser run. The car artwork and licensed font are served locally. Additional modules and research data load on demand. Visual review covered the eight desktop and phone views. Separate browser checks exercised report retry, missing optional race context and forecast recovery after a temporary service failure.

The Python suite passed 40 tests. The artifact release check replayed 2,286 saved forecasts. The new read-only context route verifies the snapshot manifest and requested file hashes before exposing driver, stint, pit and race-control records.
