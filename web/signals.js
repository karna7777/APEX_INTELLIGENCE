import {
  $,
  state as S,
  get,
  esc,
  n,
  pct,
  select,
  stats,
  table,
  heading,
} from "./core.js";
import { plot, mark } from "./plots.js";
const channels = {
  speed: ["Mean speed", "km/h"],
  throttle: ["Throttle", "%"],
  braking: ["Braking fraction", "fraction"],
  gear: ["Mean gear", "gear"],
  rpm: ["Engine speed", "rpm"],
  speed_step: ["Largest speed change", "km/h"],
};
function pedalDisplay(sample) {
  return (
    '<div class="pedals">' +
    [
      ["Mean throttle", sample.throttle, "throttle"],
      ["Samples braking", 100 * sample.braking, "brake"],
    ]
      .map(
        ([label, value, kind]) =>
          "<div><span>" +
          label +
          "</span><b>" +
          n(value, 1) +
          '%</b><i class="' +
          kind +
          '" aria-hidden="true"><em style="width:' +
          Math.min(100, Math.max(0, value)) +
          '%"></em></i></div>',
      )
      .join("") +
    "</div>"
  );
}
export async function render(page, main, active) {
  const anomaly = page === "anomaly",
    t = await get("telemetry");
  if (!active()) return;
  const keys = anomaly ? t.test : [...new Set(t.rows.map((x) => x.session))];
  if (!keys.length) throw Error("No telemetry sessions available");
  const s = S.tele;
  if (!keys.includes(s.key)) {
    s.key = keys[0];
    s.x = 0;
    s.zoom = 60;
  }
  s.detector ??= "robust";
  s.first ??= "speed";
  s.driver ??= "both";
  const label = (k) =>
    S.report.audit[k].circuit + " · " + S.report.audit[k].date;
  main.innerHTML =
    heading(
      anomaly
        ? "Signal review / Held-out windows"
        : "Driver comparison / Historical samples",
      anomaly ? "Anomaly Centre" : "Telemetry Studio",
      anomaly
        ? "Investigate unusual five-second windows. A high score alone cannot diagnose a mechanical fault."
        : "Compare two drivers at the same elapsed time. Track positions and corners are unavailable. Every point summarises five seconds of irregular samples.",
    ) +
    '<div class="controls">' +
    select(
      "session",
      "Study session",
      keys.map((k) => [k, label(k)]),
      s.key,
    ) +
    (anomaly
      ? select(
          "detector",
          "Detector",
          [
            ["robust", "Robust deviation"],
            ["reconstruction", "Autoencoder error"],
          ],
          s.detector,
        )
      : select(
          "channel",
          "First trace",
          Object.entries(channels).map(([k, v]) => [k, v[0]]),
          s.first,
        )) +
    select(
      "drivers",
      "Overlay",
      [
        ["both", "Both drivers"],
        ["1", "Driver 1"],
        ["11", "Driver 11"],
      ],
      s.driver,
    ) +
    select(
      "zoom",
      "Visible duration",
      [
        [60, "5 minutes"],
        [24, "2 minutes"],
        [12, "1 minute"],
      ],
      s.zoom,
    ) +
    '</div><div id="summary"></div><div class="signalGrid"><div><div class="transport"><button id="earlier" aria-label="Previous window">‹</button><button id="later" aria-label="Next window">›</button><output id="window"></output><input id="scrub" type="range" min="0" max="59" aria-label="Five-second window"></div><div id="plots"></div></div><aside id="inspect" class="readings"></aside></div><details><summary>Window records and cluster assignments</summary><div id="raw"></div></details>';
  const scrub = $("#scrub");
  let rows,
    ids,
    start,
    end,
    plots = [];
  function move(i) {
    s.x = Math.min(59, Math.max(0, Math.round(i)));
    scrub.value = s.x;
    if (s.x < start || s.x > end) draw();
    for (const el of plots) mark(el, s.x * 5);
    $("#window").textContent = s.x * 5 + "–" + (s.x + 1) * 5 + " s";
    $("#earlier").disabled = !s.x;
    $("#later").disabled = s.x === 59;
    const selected = ids.map((id) =>
      rows.find((x) => x.driver === id && x.window === s.x),
    );
    S.signalText =
      label(s.key) +
      " · " +
      $("#window").textContent +
      " · " +
      selected
        .map(
          (x, i) =>
            "Driver " +
            ids[i] +
            " " +
            (x
              ? n(x.speed, 1) +
                " km/h, " +
                n(x[s.detector]) +
                " " +
                s.detector +
                " score"
              : "missing"),
        )
        .join(" / ");
    $("#inspect").innerHTML =
      '<div class="kicker">Window ' +
      s.x +
      " / " +
      $("#window").textContent +
      "</div>" +
      selected
        .map(
          (x, i) =>
            "<h3>Driver " +
            ids[i] +
            "</h3>" +
            (x
              ? pedalDisplay(x) +
                '<dl class="list">' +
                Object.entries(channels)
                  .filter(([k]) => k !== "throttle" && k !== "braking")
                  .map(
                    ([k, [title, u]]) =>
                      "<dt>" +
                      title +
                      "</dt><dd>" +
                      n(x[k], k === "braking" ? 2 : 1) +
                      " " +
                      u +
                      "</dd>",
                  )
                  .join("") +
                "<dt>Cluster</dt><dd>" +
                x.cluster +
                "</dd></dl>" +
                (anomaly
                  ? '<p class="' +
                    (x[s.detector + "_flag"] ? "event" : "") +
                    '">' +
                    (x[s.detector + "_flag"]
                      ? "Flagged"
                      : "Below or at threshold") +
                    " · " +
                    n(x[s.detector]) +
                    " score</p>"
                  : "")
              : "<p>No retained sample.</p>"),
        )
        .join("") +
      (selected.every(Boolean) && ids.length === 2
        ? "<p>Speed difference, driver 1 minus 11 · " +
          n(selected[0].speed - selected[1].speed, 1) +
          " km/h</p>"
        : "") +
      '<p class="note">Time starts at the capture boundary. Missing windows failed sampling checks. Clusters describe patterns and have no rank.</p>';
  }
  function draw() {
    start = Math.max(0, Math.min(60 - s.zoom, s.x - Math.floor(s.zoom / 2)));
    end = start + s.zoom - 1;
    const keys = anomaly
      ? [s.detector, "speed_step", "speed"]
      : [s.first, ...Object.keys(channels).filter((k) => k !== s.first)];
    const box = $("#plots");
    box.replaceChildren();
    plots = [];
    for (const k of keys) {
      const score = k === s.detector,
        el = document.createElement("section");
      el.innerHTML =
        "<h3>" +
        esc(score ? "Detector score" : channels[k][0]) +
        "</h3><div></div>";
      box.append(el);
      const graph = el.lastElementChild;
      plots.push(graph);
      const series = ids.map((id) => ({
        label: "Driver " + id,
        points: rows
          .filter(
            (x) => x.driver === id && x.window >= start && x.window <= end,
          )
          .map((x) => [x.window * 5, x[k], score && x[k + "_flag"]]),
      }));
      plot(graph, {
        series,
        axis: "Elapsed seconds",
        unit: score ? "Score" : channels[k][1],
        min: start * 5,
        max: end * 5,
        step: 5,
        height: 166,
        cursor: s.x * 5,
        select: (x) => move(x / 5),
        hover: true,
        reference: score ? t.scores[k].threshold : null,
        refLabel: "Threshold",
        label: el.firstElementChild.textContent + " by elapsed seconds",
      });
    }
  }
  function refresh() {
    ids = s.driver === "both" ? [1, 11] : [+s.driver];
    rows = t.rows.filter((x) => x.session === s.key && ids.includes(x.driver));
    if (anomaly) {
      const a = t.scores[s.detector],
        flags = rows
          .filter((x) => x[s.detector + "_flag"])
          .sort((a, b) => b[s.detector] - a[s.detector]);
      $("#summary").innerHTML =
        stats({
          "Selected flags": flags.length,
          Threshold: n(a.threshold),
          "Original flag rate": pct(a.original_flag_rate),
          "Injected flag rate": pct(a.injected_flag_rate),
        }) +
        '<p>Rates pool both test races. The synthetic test adds 60 km/h to the largest speed change. The threshold is the validation race’s 95th percentile. Larger dots identify flags.</p><h3>Review by score</h3><div class="events">' +
        (flags
          .map(
            (x) =>
              '<button data-window="' +
              x.window +
              '">' +
              x.window * 5 +
              " s · #" +
              x.driver +
              " · " +
              n(x[s.detector]) +
              "</button>",
          )
          .join("") || "No flags for this selection.") +
        "</div>";
      for (const b of document.querySelectorAll("[data-window]"))
        b.onclick = () => {
          move(+b.dataset.window);
          scrub.focus();
        };
    }
    $("#raw").innerHTML =
      table(
        [
          "Start (s)",
          "Driver",
          "km/h",
          "Throttle %",
          "Brake fraction",
          "Gear",
          "RPM",
          "Cluster",
          "Robust",
          "Autoencoder",
        ],
        rows.map((x) => [
          5 * x.window,
          x.driver,
          n(x.speed, 1),
          n(x.throttle, 1),
          n(x.braking),
          n(x.gear, 1),
          n(x.rpm, 0),
          x.cluster,
          n(x.robust) + (x.robust_flag ? " *" : ""),
          n(x.reconstruction) + (x.reconstruction_flag ? " *" : ""),
        ]),
      ) + "<p>* Above the study threshold.</p>";
    draw();
    move(s.x);
  }
  $("#session").onchange = (e) => {
    s.key = +e.target.value;
    s.x = 0;
    refresh();
  };
  $("#drivers").onchange = (e) => {
    s.driver = e.target.value;
    refresh();
  };
  $("#zoom").onchange = (e) => {
    s.zoom = +e.target.value;
    refresh();
  };
  $(anomaly ? "#detector" : "#channel").onchange = (e) => {
    s[anomaly ? "detector" : "first"] = e.target.value;
    refresh();
  };
  scrub.oninput = () => move(+scrub.value);
  $("#earlier").onclick = () => move(s.x - 1);
  $("#later").onclick = () => move(s.x + 1);
  refresh();
}
