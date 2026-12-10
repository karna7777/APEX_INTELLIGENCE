const $ = (s) => document.querySelector(s),
  view = $("#view");
const pages = [
  "Mission Control",
  "Race Replay",
  "Telemetry Studio",
  "Pace Forecast",
  "Strategy Lab",
  "Anomaly Centre",
  "Research Lab",
  "Race Engineer",
];
const n = (x, d = 3) => Number(x).toFixed(d),
  pct = (x) => n(x * 100, 1) + "%",
  esc = (x) =>
    String(x).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const stats = (o) =>
  '<div class="stats">' +
  Object.entries(o)
    .map(([k, v]) => "<div>" + k + "<output>" + esc(v) + "</output></div>")
    .join("") +
  "</div>";
const table = (heads, rows) =>
  '<div class="scroll"><table><thead><tr>' +
  heads.map((h) => "<th>" + h + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) =>
        "<tr>" + row.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
const select = (id, label, items) =>
  "<label>" +
  label +
  '<select id="' +
  id +
  '">' +
  items
    .map(([v, t]) => '<option value="' + esc(v) + '">' + esc(t) + "</option>")
    .join("") +
  "</select></label>";
const fields = (o) =>
  Object.entries(o)
    .map(
      ([k, [label, v]]) =>
        "<label>" +
        label +
        '<input required type="number" step="any" name="' +
        k +
        '" value="' +
        v +
        '"></label>',
    )
    .join("");
const values = (f) =>
  Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, Number(v)]));
let r,
  scenario = { pace: 90, laps: 20, wear: 0.12, gain: 0.6, pit: 21, noise: 1 },
  version = 0;
async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check the input values and try again.",
    );
  return data;
}
function error(el, e) {
  el.innerHTML = '<p class="error" role="alert">' + esc(e.message) + "</p>";
}
function plot(series, label) {
  const points = series.flatMap((s) => s[1]);
  if (!points.length) return "<p>No matching observations.</p>";
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]),
    lo = Math.min(...ys),
    hi = Math.max(...ys),
    a = Math.min(...xs),
    b = Math.max(...xs);
  const X = (x) => 70 + (690 * (x - a)) / (b - a || 1),
    Y = (y) => 220 - (195 * (y - lo)) / (hi - lo || 1);
  let svg = "";
  for (let i = 0; i <= 4; i++) {
    let y = 25 + i * 48.75;
    svg +=
      '<path d="M70 ' +
      y +
      'H760" stroke="#36424c"/><text x="60" y="' +
      (y + 5) +
      '" text-anchor="end">' +
      n(hi - (i * (hi - lo)) / 4, 1) +
      "</text>";
  }
  series.forEach(([name, ps], i) => {
    const color = i ? "#6fc9ff" : "#c6f465";
    svg +=
      '<path fill="none" stroke="' +
      color +
      '" stroke-width="2" d="' +
      ps
        .map(
          ([x, y], j) =>
            (!j || x - ps[j - 1][0] > 1 ? "M" : "L") + X(x) + " " + Y(y),
        )
        .join(" ") +
      '"/>';
    for (const [x, y] of ps)
      svg +=
        '<circle data-index="' +
        x +
        '" data-label="' +
        esc(name) +
        '" data-value="' +
        n(y) +
        '" cx="' +
        X(x) +
        '" cy="' +
        Y(y) +
        '" r="3" fill="' +
        color +
        '"><title>' +
        esc(name) +
        " · " +
        x +
        " · " +
        n(y) +
        "</title></circle>";
  });
  for (let j = 1; j < 5; j++) {
    const x = Math.round(a + ((b - a) * j) / 5);
    if (b - a >= 5)
      svg +=
        '<text text-anchor="middle" x="' + X(x) + '" y="245">' + x + "</text>";
  }
  return (
    '<figure><svg tabindex="0" role="img" aria-label="Use left and right arrows to inspect points. ' +
    esc(label) +
    '" viewBox="0 0 790 255" fill="#b9c7d2" font-size="16">' +
    svg +
    '<text x="70" y="245">' +
    a +
    '</text><text x="760" y="245" text-anchor="end">' +
    b +
    "</text></svg><figcaption>" +
    series
      .map(
        ([s], i) =>
          '<span class="' + (i ? "blue" : "lime") + '">● ' + esc(s) + "</span>",
      )
      .join(" &nbsp; ") +
    " &nbsp; " +
    esc(label) +
    '</figcaption><output class="readout">Move across the chart or use ← and → to inspect values.</output></figure>'
  );
}
const races = () => Object.keys(r.by_race).map((k) => [k, r.audit[k].circuit]);
let activeRace, activeDriver;
const modelName = (k) =>
  ({
    relative: "Relative pace",
    blend: "Half correction",
    boost: "Residual boosting",
    forest: "Random forest",
    median: "Three-lap median",
    persistence: "Previous lap",
    mlp: "MLP",
  })[k] || k;
function home() {
  const entries = races(),
    base = r.contenders.persistence.mae_seconds;
  view.innerHTML =
    '<div class="intro"><p>Next-lap forecasting &nbsp; / &nbsp; ' +
    esc(modelName(r.selected)) +
    " &nbsp; / &nbsp; " +
    entries.length +
    ' held-out races</p><button class="primary" id="forecast">Forecast a lap &nbsp; →</button></div>' +
    stats({
      "Mean absolute error": n(r.test.mae_seconds) + " s",
      "Within one second": pct(r.within_one_second),
      "80% interval coverage": pct(r.test.coverage),
      "Screened laps": r.test.n.toLocaleString(),
    }) +
    '<div class="overview"><div class="panel"><div class="panelHead"><h2>Lap comparison</h2><button id="jump">Open replay ↗</button></div><div class="controls">' +
    select("meeting", "Circuit", entries) +
    '<div id="car"></div></div><div id="trace">Loading race…</div></div><div class="panel"><h2>Model comparison</h2><p>Test error in seconds · Lower is better</p><div class="ranking">' +
    Object.entries(r.contenders)
      .sort((a, b) => a[1].mae_seconds - b[1].mae_seconds)
      .map(
        ([k, t]) =>
          '<div class="' +
          (k === r.selected ? "chosen" : "") +
          '"><span>' +
          esc(modelName(k)) +
          (k === r.selected ? " · selected" : "") +
          "</span><b>" +
          n(t.mae_seconds) +
          '</b><div class="track"><div style="width:' +
          (100 * t.mae_seconds) /
            Math.max(...Object.values(r.contenders).map((x) => x.mae_seconds)) +
          '%"></div></div></div>',
      )
      .join("") +
    "</div><p>Selection used earlier races. The previous-lap baseline averaged " +
    n(base) +
    ' s of error.</p><button id="research">View research ↗</button></div></div>' +
    '<div class="panel results"><h2>Race breakdown</h2>' +
    table(
      [
        "Circuit",
        "Date",
        "Laps",
        "MAE (s)",
        "Baseline (s)",
        "RMSE (s)",
        "Coverage",
      ],
      entries.map(([k, c]) => {
        const t = r.by_race[k];
        return [
          c,
          r.audit[k].date,
          t.n,
          n(t.mae_seconds),
          n(t.baseline),
          n(t.rmse_seconds),
          pct(t.coverage),
        ];
      }),
    ) +
    "</div><p>Historical screening uses final pit and flag records. Live availability and uninterrupted running are unverified. Interval width is " +
    n(r.test.width) +
    " s.</p>";
  $("#forecast").onclick = () => openPage(3);
  $("#research").onclick = () => openPage(6);
  $("#jump").onclick = () => openPage(1);
  const race = $("#meeting"),
    trace = $("#trace"),
    car = $("#car");
  if (activeRace) race.value = activeRace;
  race.onchange = async () => {
    const k = race.value;
    activeRace = k;
    car.replaceChildren();
    trace.textContent = "Loading race…";
    try {
      const rows = await api("replay/" + k);
      if (!race.isConnected || race.value !== k) return;
      const ids = [...new Set(rows.map((x) => x.driver_number))].sort(
        (a, b) => a - b,
      );
      car.innerHTML = select(
        "number",
        "Driver",
        ids.map((x) => [x, "No. " + x]),
      );
      const d = $("#number");
      if (ids.includes(Number(activeDriver))) d.value = activeDriver;
      d.onchange = () => {
        activeDriver = d.value;
        const g = rows.filter((x) => x.driver_number == d.value);
        trace.innerHTML =
          plot(
            [
              ["Observed", g.map((x) => [x.lap_number + 1, x.target])],
              ["Forecast", g.map((x) => [x.lap_number + 1, x.prediction])],
            ],
            "Lap time (s) by lap number",
          ) +
          "<p>" +
          g.length +
          " scored laps · Gaps indicate excluded laps</p>";
      };
      d.onchange();
    } catch (e) {
      error(trace, e);
    }
  };
  race.onchange();
}
function replay() {
  view.innerHTML =
    '<p>Step through scored laps. Gaps are excluded observations.</p><div class="controls">' +
    select("race", "Race", races()) +
    '<div id="drivers"></div></div><section></section>';
  const race = $("#race"),
    out = $("section"),
    drivers = $("#drivers");
  if (activeRace) race.value = activeRace;
  race.onchange = async () => {
    const key = race.value;
    activeRace = key;
    out.textContent = "Loading laps…";
    drivers.innerHTML = "";
    try {
      const rows = await api("replay/" + key);
      if (race.value !== key || !race.isConnected) return;
      drivers.innerHTML = select(
        "driver",
        "Driver number",
        [...new Set(rows.map((x) => x.driver_number))].map((x) => [x, x]),
      );
      const d = $("#driver");
      if ([...d.options].some((o) => o.value === activeDriver))
        d.value = activeDriver;
      d.onchange = () => {
        activeDriver = d.value;
        const g = rows.filter((x) => x.driver_number == d.value);
        out.innerHTML =
          '<label>Scored observation<input type="range" min="1" max="' +
          g.length +
          '" value="' +
          g.length +
          '"></label><article></article>';
        const slider = $("input");
        slider.oninput = () => {
          let f = g.slice(0, +slider.value),
            x = f.at(-1);
          $("article").innerHTML =
            stats({
              "Target lap": x.lap_number + 1,
              Observed: n(x.target) + " s",
              Forecast: n(x.prediction) + " s",
              Compound: x.compound,
            }) +
            plot(
              [
                ["Observed", f.map((x) => [x.lap_number + 1, x.target])],
                ["Forecast", f.map((x) => [x.lap_number + 1, x.prediction])],
              ],
              "Seconds by target lap",
            ) +
            table(
              ["Lap", "Observed (s)", "Forecast (s)", "80% interval (s)"],
              f
                .slice()
                .reverse()
                .map((x) => [
                  x.lap_number + 1,
                  n(x.target),
                  n(x.prediction),
                  n(x.lower) + " – " + n(x.upper),
                ]),
            );
        };
        slider.oninput();
      };
      d.onchange();
    } catch (e) {
      error(out, e);
    }
  };
  race.onchange();
}
async function telemetry(anomaly, v) {
  const t = await api("telemetry");
  if (v !== version) return;
  const keys = anomaly ? t.test : [...new Set(t.rows.map((x) => x.session))];
  const channels = anomaly
    ? [
        ["robust", "Robust score"],
        ["reconstruction", "Reconstruction error"],
      ]
    : [
        ["speed", "Mean speed (km/h)"],
        ["throttle", "Mean throttle (%)"],
        ["braking", "Braking fraction"],
        ["rpm", "Mean RPM"],
        ["gear", "Mean gear"],
      ];
  view.innerHTML =
    "<p>" +
    esc(t.scope) +
    '</p><div class="controls">' +
    select(
      "race",
      "Session",
      keys.map((k) => [k, r.audit[k].circuit]),
    ) +
    select("channel", "Measure", channels) +
    "</div><section></section>";
  function draw() {
    const key = $("#channel").value,
      f = t.rows.filter((x) => x.session == $("#race").value),
      s = t.scores[key];
    $("section").innerHTML =
      (s
        ? stats({
            Threshold: n(s.threshold),
            "Original flag rate": pct(s.original_flag_rate),
            "Injected flag rate": pct(s.injected_flag_rate),
          }) +
          "<p>Rates pool both test races. Flags indicate unusual windows. No mechanical diagnosis is available.</p>"
        : "") +
      plot(
        [1, 11].map((d) => [
          "Driver " + d,
          f.filter((x) => x.driver === d).map((x) => [x.window, x[key]]),
        ]),
        "Five-second window index · " + channels.find((x) => x[0] === key)[1],
      ) +
      table(
        ["Window", "Driver", "Value", s ? "Flag" : "Cluster"],
        f.map((x) => [
          x.window,
          x.driver,
          n(x[key]),
          s ? (x[key + "_flag"] ? "Review" : "—") : x.cluster,
        ]),
      );
  }
  $("#race").onchange = $("#channel").onchange = draw;
  draw();
}
function form(html, label, run) {
  view.innerHTML +=
    "<form>" +
    html +
    '<button class="primary">' +
    label +
    "</button></form><section></section>";
  const f = $("form"),
    out = $("section");
  f.onsubmit = async (e) => {
    e.preventDefault();
    out.textContent = "Calculating…";
    try {
      await run(f, out);
    } catch (err) {
      error(out, err);
    }
  };
}
function pace() {
  view.innerHTML =
    "<p>Enter three consecutive completed laps, oldest first. Defaults are editable examples.</p>";
  form(
    fields({
      lap: ["Completed lap", 15],
      a: ["Oldest (s)", 91],
      b: ["Previous (s)", 90.8],
      c: ["Latest (s)", 90.6],
    }),
    "Forecast next lap",
    async (f, out) => {
      const { lap, a, b, c } = values(f),
        p = await api("forecast", { lap, history: [a, b, c] });
      out.innerHTML =
        stats({
          "Next lap": n(p.seconds) + " s",
          "Nominal interval": n(p.lower) + " – " + n(p.upper),
          "Change from latest": n(p.versus_last) + " s",
        }) +
        "<p>" +
        esc(p.scope) +
        "</p><button>Use forecast in Strategy Lab</button>";
      out.querySelector("button").onclick = () => {
        scenario.pace = +n(p.seconds);
        openPage(4);
      };
    },
  );
}
function strategy() {
  view.innerHTML =
    "<p>Compare staying out with one stop. All inputs are assumptions. A stop resets accumulated wear and applies the fresh-tyre gain on subsequent laps. Rules, traffic and interruptions are excluded.</p>";
  const labels = [
    "Initial pace (s)",
    "Remaining laps",
    "Wear (s/lap)",
    "Fresh gain (s)",
    "Pit loss (s)",
    "Noise scale (s)",
  ];
  form(
    fields(
      Object.fromEntries(
        Object.entries(scenario).map(([k, x], i) => [k, [labels[i], x]]),
      ),
    ),
    "Compare scenarios",
    async (f, out) => {
      const q = values(f),
        s = await api("strategy", q);
      scenario = q;
      out.innerHTML =
        stats({
          "Shortest expected time": s.best
            ? "Stop after lap " + s.best
            : "Stay out",
          "Paired draws": s.draws,
          Seed: s.seed,
        }) +
        "<p>Scenario laps start at 1. Negative differences favour stopping. Percentiles describe assumed noise.</p>" +
        plot(
          [["Time difference", s.rows.slice(1).map((x) => [x.after, x.delta])]],
          "Seconds versus staying out by stop lap",
        ) +
        table(
          [
            "Action",
            "Expected (s)",
            "P10–P90 (s)",
            "Δ vs stay (s)",
            "Δ if pit +2 s",
            "Faster draws",
          ],
          s.rows.map((x) => [
            x.after ? "After " + x.after : "Stay out",
            n(x.seconds, 2),
            n(x.p10, 1) + " – " + n(x.p90, 1),
            n(x.delta, 2),
            n(x.plus_two_pit, 2),
            pct(x.faster),
          ]),
        );
    },
  );
  $("form").requestSubmit();
}
function lab() {
  view.innerHTML =
    "<p>Six expanding validation folds selected the model by equal-race MAE. Test errors pool laps across later races. These races have now been evaluated.</p>" +
    table(
      ["Model", "Validation MAE (s)", "Test MAE (s)", "Test RMSE (s)"],
      Object.entries(r.contenders)
        .sort(([a], [b]) => r.validation_race_mae[a] - r.validation_race_mae[b])
        .map(([k, t]) => [
          k,
          n(r.validation_race_mae[k]),
          n(t.mae_seconds),
          n(t.rmse_seconds),
        ]),
    ) +
    "<h2>Relative model feature sensitivity</h2><p>Average validation MAE increase in seconds after shuffling one input to the full relative model. Correlated changes complicate interpretation.</p>" +
    table(
      ["Feature", "Increase (s)"],
      Object.entries(r.permutation_mae_increase).map(([k, x]) => [k, n(x)]),
    ) +
    "<h2>Frozen protocol · SHA-256</h2><pre>" +
    r.lock_sha256 +
    "</pre>";
}
function engineer() {
  view.innerHTML =
    "<p>Evidence lookup uses fixed analytical tools. Strategy uses the last submitted assumptions or the editable defaults.</p>";
  form(
    select("topic", "Evidence", [
      ["pace", "How accurate was the forecast?"],
      ["coverage", "How often did the interval cover?"],
      ["anomalies", "What did the detector catch?"],
      ["strategy", "Which scenario was shortest?"],
    ]),
    "Inspect evidence",
    async (f, out) => {
      const topic = f.querySelector("select").value,
        x = await api("engineer", { topic, scenario });
      out.innerHTML =
        "<h2>" +
        esc(x.answer) +
        "</h2><p>" +
        esc(x.source) +
        "</p><pre>" +
        esc(
          JSON.stringify(
            topic === "strategy"
              ? { scenario, evidence: x.evidence }
              : x.evidence,
            null,
            2,
          ),
        ) +
        "</pre>";
    },
  );
}
async function openPage(i) {
  const v = ++version;
  window.scrollTo(0, 0);
  document
    .querySelectorAll("nav button")
    .forEach((b, j) =>
      b.setAttribute("aria-current", i === j ? "page" : "false"),
    );
  $("#section").textContent = [
    "OVERVIEW",
    "HISTORICAL TIMING",
    "DRIVER COMPARISON",
    "PREDICTIVE INTELLIGENCE",
    "SCENARIO SIMULATION",
    "SIGNAL REVIEW",
    "MODEL EVALUATION",
    "EVIDENCE LOOKUP",
  ][i];
  $("h1").textContent = pages[i];
  view.textContent = "Loading research…";
  try {
    r ??= await api("research");
    if (v === version)
      await [
        home,
        replay,
        () => telemetry(false, v),
        pace,
        strategy,
        () => telemetry(true, v),
        lab,
        engineer,
      ][i]();
  } catch (e) {
    if (v === version) error(view, e);
  }
}
pages.forEach((p, i) => {
  let b = document.createElement("button");
  const icons = [
    "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    "M4 5v14l11-7z M19 5v14",
    "M2 12h5l3-8 4 16 3-8h5",
    "M3 19V5 M3 19h18 M6 15l5-6 4 3 6-8",
    "M5 21v-7l7-5V3 M12 9l7 5v7 M9 6l3-3 3 3",
    "M12 3 2 20h20z M12 9v5 M12 17v.5",
    "M4 20V10h4v10z M10 20V4h4v16z M16 20V7h4v13z",
    "M4 15v-4a8 8 0 0 1 16 0v6q0 4-7 4 M4 11h3v6H4z M17 11h3v6h-3z",
  ];
  b.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    icons[i] +
    '"/></svg>' +
    p;
  b.onclick = () => {
    openPage(i);
    b.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  $("nav").append(b);
});
openPage(0);

// The same inspection works on irregular, gapped observations and with a keyboard.
function inspectChart(event) {
  const svg = event.target.closest("figure svg");
  if (!svg) return;
  const points = [...svg.querySelectorAll("circle[data-index]")];
  if (!points.length) return;
  const xs = [...new Set(points.map((p) => +p.dataset.index))].sort(
    (a, b) => a - b,
  );
  let x;
  if (event.type === "keydown") {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const i = xs.indexOf(Number(svg.dataset.current));
    x =
      event.key === "Home"
        ? xs[0]
        : event.key === "End"
          ? xs.at(-1)
          : xs[
              Math.max(
                0,
                Math.min(
                  xs.length - 1,
                  i + (event.key === "ArrowRight" ? 1 : -1),
                ),
              )
            ];
  } else {
    const pos = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    ).x;
    const distance = (p) => Math.abs(p.cx.baseVal.value - pos);
    x = +points.reduce((a, b) => (distance(a) <= distance(b) ? a : b)).dataset
      .index;
  }
  svg.dataset.current = x;
  const labels = [];
  for (const p of points) {
    const active = +p.dataset.index === x;
    p.setAttribute("r", active ? 6 : 3);
    if (active) labels.push(p.dataset.label + " " + p.dataset.value);
  }
  svg.closest("figure").querySelector(".readout").textContent =
    x + "   /   " + labels.join("   ·   ");
}
view.addEventListener("pointermove", inspectChart);
view.addEventListener("pointerdown", inspectChart);
view.addEventListener("keydown", inspectChart);
