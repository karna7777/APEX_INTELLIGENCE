import {
  $,
  state as S,
  get,
  api,
  esc,
  n,
  pct,
  signed,
  stats,
  table,
  heading,
  field,
  values,
  error,
  names,
  ranking,
  select,
} from "./core.js";
import { plot, mark } from "./plots.js";
function bind(form, out, run) {
  let seq = 0;
  form.oninput = () => {
    seq++;
    out.innerHTML = "<p>Inputs changed. Submit to update the result.</p>";
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const id = ++seq;
    out.innerHTML = '<p role="status">Calculating…</p>';
    try {
      await run(values(form), () => seq === id && form.isConnected);
    } catch (e) {
      if (seq === id) error(out, e);
    }
  };
  form.requestSubmit();
}
function pace(main) {
  const h = S.history || { lap: 15, a: 91, b: 90.8, c: 90.6 },
    origin = S.origin;
  main.innerHTML =
    heading(
      "Predictive intelligence / One lap ahead",
      "Pace Forecast",
      "Enter three consecutive completed laps, oldest first. The estimate assumes the next lap meets the historical screen.",
    ) +
    '<div class="split"><div><h2>Lap history</h2><p>' +
    (origin
      ? esc(origin.name) + " · " + esc(origin.circuit) + " · Replay inputs"
      : "Editable example inputs") +
    "</p><form>" +
    field("lap", "Latest completed lap", h.lap, 3, 100, 1) +
    field("a", "Oldest time (s)", h.a, 30, 600) +
    field("b", "Previous time (s)", h.b, 30, 600) +
    field("c", "Latest time (s)", h.c, 30, 600) +
    '<button class="primary">Forecast next lap →</button></form></div><section id="result" aria-live="polite"></section></div><section class="work"><h2>How the estimate works</h2><p>The relative model learns a correction to the latest lap from lap number and changes across three times. Adding the same amount to all three shifts the forecast by that amount. The interval uses absolute errors from two later calibration races. It does not guarantee coverage for this driver.</p><a href="#research">Inspect model comparison and errors →</a></section>';
  const out = $("#result");
  bind($("form"), out, async (q, current) => {
    const p = await api("forecast", { lap: q.lap, history: [q.a, q.b, q.c] });
    if (!current()) return;
    const match =
      origin &&
      q.lap === origin.lap_number &&
      q.a === origin.lag3 &&
      q.b === origin.lag2 &&
      q.c === origin.last_lap;
    S.history = q;
    S.origin = match ? origin : null;
    out.innerHTML =
      '<div class="kicker">Lap ' +
      (q.lap + 1) +
      " / " +
      esc(names[p.model]) +
      '</div><div class="big">' +
      n(p.seconds) +
      " s</div>" +
      stats({
        "80% prediction interval": n(p.lower) + " – " + n(p.upper) + " s",
        "Change from latest": signed(p.versus_last) + " s",
      }) +
      '<div id="forecastPlot"></div>' +
      (match
        ? "<p>Recorded target · " +
          n(origin.target) +
          " s. Forecast minus observed · " +
          signed(p.seconds - origin.target) +
          " s.</p>"
        : "") +
      "<p>" +
      esc(p.scope) +
      '</p><button id="send">Use pace in Strategy Lab →</button>';
    plot($("#forecastPlot"), {
      axis: "Lap",
      unit: "Seconds",
      min: q.lap - 2,
      max: q.lap + 1,
      cursor: q.lap + 1,
      series: [
        {
          label: match ? "Observed" : "Entered",
          points: [
            [q.lap - 2, q.a],
            [q.lap - 1, q.b],
            [q.lap, q.c],
            ...(match ? [[q.lap + 1, origin.target]] : []),
          ],
        },
        { label: "Forecast", points: [[q.lap + 1, p.seconds]] },
      ],
      band: [[q.lap + 1, p.lower, p.upper]],
      hover: true,
    });
    $("#send").onclick = () => {
      S.pendingPace = +n(p.seconds);
      location.hash = "strategy";
    };
  });
}
function strategy(main) {
  const q = { ...S.scenario, pace: S.pendingPace ?? S.scenario.pace };
  let previewStop = S.previewStop;
  delete S.previewStop;
  main.innerHTML =
    heading(
      "Scenario simulation / Single driver",
      "Strategy Lab",
      "Compare staying out with one stop. Wear, fresh-tyre gain and pit loss are assumptions. Traffic, legal constraints and compound effects are outside this simulation.",
    ) +
    '<div class="split"><div><h2>Scenario inputs</h2><p>' +
    (S.pendingPace != null
      ? "Initial pace transferred from the one-lap forecast."
      : "Use editable assumptions or transfer a pace forecast.") +
    "</p><form>" +
    field("pace", "Initial pace (s)", q.pace, 30, 600) +
    field("laps", "Remaining laps", q.laps, 2, 80, 1) +
    field("wear", "Wear (s per lap)", q.wear, 0, 5) +
    field("gain", "Fresh gain (s)", q.gain, 0, 10) +
    field("pit", "Pit loss (s)", q.pit, 0, 120) +
    field("noise", "Noise scale (s)", q.noise, 0, 10) +
    '<button class="primary">Compare strategies →</button></form></div><section id="result"></section></div>';
  const out = $("#result");
  bind($("form"), out, async (q, current) => {
    const s = await api("strategy", q);
    if (!current()) return;
    S.scenario = q;
    S.pendingPace = null;
    const action = (i) => (i ? "Stop after lap " + i : "Stay out");
    out.innerHTML =
      '<div class="kicker">Shortest expected time</div><h2>' +
      action(s.best) +
      "</h2><p>" +
      s.draws.toLocaleString() +
      " paired draws · Seed " +
      s.seed +
      ' · Negative differences favour stopping.</p><div id="delta"></div><label>Inspect stop after scenario lap (0 = stay out)<input id="stop" type="range" min="0" max="' +
      (q.laps - 1) +
      '" value="' +
      s.best +
      '"></label><div id="plan" aria-live="polite"></div><p>Stopping resets wear and applies the fresh gain on subsequent laps. Percentiles reflect the assumed noise. Shared pace shocks cancel in paired differences.</p><details><summary>All alternatives and pit sensitivity</summary>' +
      table(
        [
          "Action",
          "Expected (s)",
          "Draw mean (s)",
          "P10–P90 (s)",
          "Δ (s)",
          "Δ if pit +2 s",
          "Faster draws",
        ],
        s.rows.map((x) => [
          action(x.after),
          n(x.seconds),
          n(x.mean),
          n(x.p10) + " – " + n(x.p90),
          signed(x.delta),
          signed(x.plus_two_pit),
          pct(x.faster),
        ]),
      ) +
      "</details>";
    const slider = $("#stop"),
      chart = $("#delta");
    function choose(i) {
      slider.value = i;
      mark(chart, i);
      const x = s.rows[i];
      $("#plan").innerHTML =
        "<h3>" +
        action(i) +
        '</h3><div class="stintBar" aria-hidden="true"><i style="width:' +
        (100 * (i || q.laps)) / q.laps +
        '%"></i></div><p>' +
        (i
          ? i + " laps · Pit · " + (q.laps - i) + " fresh laps"
          : q.laps + " laps on current tyres") +
        "</p>" +
        stats({
          "Expected time": n(x.seconds) + " s",
          "Δ vs staying out": signed(x.delta) + " s",
          "P10–P90": n(x.p10, 1) + " – " + n(x.p90, 1) + " s",
          "Faster draws": pct(x.faster),
          "Δ with +2 s pit loss": signed(x.plus_two_pit) + " s",
        });
    }
    plot(chart, {
      axis: "Stop lap (0 = stay out)",
      unit: "Seconds",
      min: 0,
      max: q.laps - 1,
      reference: 0,
      refLabel: "Stay out",
      series: [
        {
          label: "Simulated difference",
          points: s.rows.map((x) => [x.after, x.delta]),
        },
      ],
      select: choose,
      cursor: s.best,
    });
    slider.oninput = () => choose(+slider.value);
    const selectedStop = s.rows[previewStop] ? previewStop : s.best;
    slider.value = selectedStop;
    choose(selectedStop);
    previewStop = undefined;
  });
}
async function research(main, active) {
  const r = S.report,
    d = await get("studies");
  if (!active()) return;
  const races = Object.keys(r.by_race);
  main.innerHTML =
    heading(
      "Research report / Screened v3",
      "Research Lab",
      "Can changes in recent lap times improve a one-lap forecast across circuits? The test covers three later races. Every test race has now been evaluated.",
    ) +
    stats({
      "Scored targets": r.test.n,
      "Mean absolute error": n(r.test.mae_seconds) + " s",
      "Median absolute error": n(r.median_absolute_error) + " s",
      "Within one second": pct(r.within_one_second),
      RMSE: n(r.test.rmse_seconds) + " s",
    }) +
    '<div class="editorial"><section><div class="kicker">Evaluation protocol</div><h2>Whole races, in time order</h2><p>Six expanding folds selected ' +
    esc(names[r.selected]) +
    " by equal-race mean absolute error. Two separate races supplied " +
    d.calibration_n +
    " calibration examples. Final scores pool laps, so larger races carry more weight.</p><p>Only the completed lap number and pairwise changes in the three preceding times enter the boosted correction. The blend halves that correction. The other baselines repeat the previous lap or take the three-lap median.</p><p>Future pit, stint and flag information screens historical targets. It cannot determine live eligibility. Corrected timing may have arrived later. The interval is " +
    n(r.test.width) +
    " s wide and covered " +
    pct(r.test.coverage) +
    ' of test targets. Race dependence limits generalisation.</p></section><section><div class="kicker">Same scored laps</div><h2>Model comparison</h2>' +
    table(
      ["Model", "Validation MAE (s)", "Test MAE (s)", "Test RMSE (s)"],
      Object.entries(r.contenders).map(([k, v]) => [
        names[k],
        n(r.validation_race_mae[k]),
        n(v.mae_seconds),
        n(v.rmse_seconds),
      ]),
    ) +
    "<h3>Relative model sensitivity</h3>" +
    ranking(Object.entries(r.permutation_mae_increase)) +
    "<p>Mean validation MAE change after shuffling an input. Bar lengths show magnitude. Correlated differences limit interpretation.</p></section></div>" +
    '<section class="work"><h2>Race errors</h2>' +
    table(
      [
        "Circuit",
        "Source rows",
        "Scored",
        "MAE (s)",
        "Baseline (s)",
        "RMSE (s)",
        "Coverage",
      ],
      races.map((k) => {
        const v = r.by_race[k];
        return [
          r.audit[k].circuit,
          r.audit[k].source,
          v.n,
          n(v.mae_seconds),
          n(v.baseline),
          n(v.rmse_seconds),
          pct(v.coverage),
        ];
      }),
    ) +
    "<p>Only three independent race groups are available. The descriptive race bootstrap range for model minus baseline MAE is " +
    r.paired_bootstrap_95.map((x) => n(x)).join(" to ") +
    " s. Large misses can dominate RMSE.</p>" +
    select(
      "resRace",
      "Inspect signed errors",
      races.map((k) => [k, r.audit[k].circuit]),
      S.race,
    ) +
    '<div id="distribution"></div></section>' +
    "<details><summary>Dataset, folds and compound slices</summary>" +
    table(
      ["Date", "Circuit", "Partition", "Source rows", "Retained"],
      Object.values(r.audit)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((x) => [x.date, x.circuit, x.partition, x.source, x.retained]),
    ) +
    table(
      ["Validation race", "Selected model MAE (s)"],
      d.folds.map((x) => [
        r.audit[x.session].circuit,
        n(x.scores[r.selected].mae_seconds),
      ]),
    ) +
    table(
      ["Compound", "Targets", "MAE (s)", "Coverage"],
      Object.entries(d.by_compound).map(([k, x]) => [
        k,
        x.n,
        n(x.mae_seconds),
        pct(x.coverage),
      ]),
    ) +
    "</details>" +
    (d.sequence
      ? "<details><summary>Archived experiments and ablations</summary><p>Earlier releases used different races. Their test results informed later development. In v2 the validation winner lost to persistence, motivating removal of absolute circuit pace.</p>" +
        table(
          ["Release", "Targets", "MAE (s)"],
          Object.entries(d.previous).map(([k, x]) => [
            k,
            x.n,
            n(x.mae_seconds),
          ]),
        ) +
        "<p>Development-only sequence study · 20 epochs, one seed and two validation races. Optimiser and regularisation comparisons share the same history length.</p>" +
        table(
          ["Cell", "Optimiser", "Weight decay", "Validation MAE (s)"],
          d.sequence.map((x) => [
            x.cell,
            x.optimizer,
            x.weight_decay,
            n(x.final.mae_seconds, 4),
          ]),
        ) +
        "</details>"
      : "") +
    "<details><summary>Reproducibility and source hashes</summary><p>Historical OpenF1 snapshots · " +
    (d.local_build
      ? "Regenerated local release"
      : "Frozen screened-v3 release") +
    ". Run python -m apex.validate_release from the configured project environment. See docs/research/WORKSTATION.md for the full protocol.</p><pre>" +
    esc(
      JSON.stringify(
        { protocol_sha256: r.lock_sha256, source_sha256: d.code },
        null,
        2,
      ),
    ) +
    "</pre></details>";
  const selectRace = $("#resRace"),
    dist = $("#distribution");
  selectRace.onchange = async () => {
    const k = selectRace.value;
    dist.textContent = "Loading errors…";
    try {
      const rows = await get("replay/" + k);
      if (k !== selectRace.value) return;
      const edges = [-Infinity, -5, -2, -1, -0.5, 0, 0.5, 1, 2, 5, Infinity],
        counts = edges.slice(1).map(() => 0);
      for (const x of rows)
        counts[edges.findIndex((v) => x.prediction - x.target < v) - 1]++;
      dist.innerHTML =
        '<p>Forecast minus observed, in seconds. Negative values mean a faster forecast. Bins include the lower bound and retain both tails.</p><div class="hist">' +
        counts
          .map(
            (c, i) =>
              "<div><span>" +
              (i === 0
                ? "Below −5"
                : i === 9
                  ? "5 or more"
                  : edges[i] + " to " + edges[i + 1]) +
              '</span><i style="width:' +
              (100 * c) / Math.max(...counts) +
              '%"></i><b>' +
              c +
              "</b></div>",
          )
          .join("") +
        "</div>";
    } catch (e) {
      error(dist, e);
    }
  };
  selectRace.onchange();
}
export function render(page, main, active) {
  if (page === "research") return research(main, active);
  if (page === "pace") pace(main);
  else strategy(main);
}
