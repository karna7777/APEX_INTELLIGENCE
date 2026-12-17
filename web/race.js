import {
  $,
  state as S,
  get,
  esc,
  n,
  pct,
  clock,
  signed,
  select,
  stats,
  table,
  heading,
} from "./core.js";
import { plot, mark } from "./plots.js";
import { circuits } from "./circuits.js";

function circuitOutline(key, name) {
  const points = circuits[key];
  if (!points) return "";
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const bounds = [x, y, Math.max(...xs) - x, Math.max(...ys) - y].join(" ");
  return `<svg class="outline" role="img" aria-label="${esc(name)} circuit outline" viewBox="${bounds}">
    <polygon points="${points.join(" ")}" pathLength="1"/>
  </svg>`;
}
const venues = {
  11420: ["Las Vegas", "21", "🇺🇸", "Las Vegas Strip Circuit"],
  11428: ["Qatar", "22", "🇶🇦", "Lusail International Circuit"],
  11436: ["Abu Dhabi", "23", "🇦🇪", "Yas Marina Circuit"],
};
const tyre = (t) =>
  ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"].includes(t) ? t : "UNKNOWN";
export async function render(page, main, active) {
  const replay = page === "replay",
    r = S.report,
    keys = Object.keys(r.by_race);
  if (!keys.includes(S.race)) S.race = keys[0];
  const key = S.race,
    [rows, meta] = await Promise.all([
      get("replay/" + key),
      get("context/" + key).catch(() => null),
    ]);
  if (!active()) return;
  if (!rows.length) throw Error("No scored laps in this race.");
  const [title, round, flag, circuit] = venues[key],
    date = new Date(r.audit[key].date + "T00:00Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const drivers = new Map(
    (meta?.drivers || []).map((d) => [d.driver_number, d]),
  );
  const ids = [...new Set(rows.map((x) => x.driver_number))].sort(
    (a, b) => a - b,
  );
  const name = (id) => {
    const d = drivers.get(+id);
    return d
      ? [d.first_name, d.last_name].filter(Boolean).join(" ")
      : "Driver " + id;
  };
  const choices = ids.map((id) => [id, id + "  ·  " + name(id)]);
  if (!ids.includes(+S.driver)) S.driver = ids[0];
  if (+S.compare === +S.driver || !ids.includes(+S.compare)) S.compare = "";
  const raceSelect = select(
    "race",
    "Grand Prix",
    keys.map((k) => [k, venues[k][0]]),
    key,
  );
  const header =
    '<section class="hero"><div class="heroInner"><div class="kicker"><span class="flag" aria-hidden="true">' +
    flag +
    "</span>2026 SEASON <i></i> ROUND " +
    round +
    "</div><h1>" +
    title +
    "<br> Grand Prix</h1><p>" +
    circuit +
    " <span>·</span> " +
    date +
    ' UTC</p><div class="actions"><a class="primary" href="#replay">▷ &nbsp; Race replay</a><button id="switch" aria-expanded="false">Change race &nbsp;⌄</button></div><div id="picker" hidden>' +
    raceSelect +
    "</div></div>" +
    circuitOutline(key, circuit) +
    '<div class="heroFoot"><small>HISTORICAL SESSION</small><div><button id="prevRace" aria-label="Previous race">←</button> <b>0' +
    (keys.indexOf(key) + 1) +
    " / 0" +
    keys.length +
    '</b> <button id="nextRace" aria-label="Next race">→</button></div></div></section>';
  main.innerHTML =
    (replay
      ? heading(
          "Historical session / Round " + round,
          title + " replay",
          "Step through lap numbers. Playback advances one lap per second at 1×. Drivers are compared by lap number, without inferred track positions.",
        ) + raceSelect
      : header) +
    '<section class="work"><div class="row"><div><div class="kicker">' +
    (replay ? "Race replay" : "Mission control") +
    " / " +
    title +
    '</div><h2>Lap analysis</h2></div><div class="controls">' +
    select("driver", "Driver", choices, S.driver) +
    select(
      "compare",
      "Compare with",
      [["", "No comparison"], ...choices.filter(([id]) => id !== +S.driver)],
      S.compare,
    ) +
    "</div></div>" +
    '<div class="deck broadcast"><section class="timing"><h3>Lap timing</h3><div class="towerHead"><span>RANK / DRIVER</span><span id="towerLap"></span></div><div class="towerRows" id="tower"></div><p class="note">Scored lap times · gaps to fastest</p></section><div class="trace"><div class="row"><h3>Race pace</h3><div class="controls">' +
    (replay
      ? '<label class="check"><input type="checkbox" id="follow" checked> Through selected lap</label>'
      : "") +
    '<label class="check"><input type="checkbox" id="band" checked> Interval</label></div></div><div id="pacePlot"></div><div class="transport"><button id="play">▶ Play</button><button id="back" aria-label="Previous lap">‹</button><button id="next" aria-label="Next lap">›</button><output id="counter"></output>' +
    select(
      "speed",
      "Speed",
      [
        [0.5, "0.5×"],
        [1, "1×"],
        [2, "2×"],
        [4, "4×"],
      ],
      S.speed,
    ) +
    '</div><div class="tape"><div id="ticks"></div><input type="range" id="lap" aria-label="Race lap" min="1" step="1"></div><p class="note">Select a chart point or scrub the lap strip. Blank sections have no scored target.</p></div><aside class="readings" id="detail"></aside></div>' +
    '<div id="events"></div><details><summary>Scored lap records</summary><div id="records"></div></details></section>' +
    '<section class="work"><div class="kicker">Model evaluation / ' +
    title +
    "</div><h2>Race performance</h2>" +
    stats({
      "Scored laps": r.by_race[key].n,
      "Mean absolute error": n(r.by_race[key].mae_seconds) + " s",
      "Previous lap baseline": n(r.by_race[key].baseline) + " s",
      "80% interval coverage": pct(r.by_race[key].coverage),
    }) +
    '<p>Screening uses retrospective pit and flag records. Green conditions and live availability remain unverified.</p><a href="#research">Compare all races and models →</a></section>';
  if (!replay) {
    const hero = $(".hero");
    if (!sessionStorage.getItem("apex-entered")) {
      hero.classList.add("enter");
      sessionStorage.setItem("apex-entered", "1");
      const skip = () => hero.classList.remove("enter");
      hero.onpointerdown = skip;
      hero.onfocusin = skip;
    }
    $("#switch").onclick = () => {
      const p = $("#picker");
      p.hidden = !p.hidden;
      $("#switch").setAttribute("aria-expanded", !p.hidden);
      if (!p.hidden) $("#race").focus();
    };
    for (const [id, step] of [
      ["#prevRace", -1],
      ["#nextRace", 1],
    ])
      $(id).onclick = () =>
        change(keys[(keys.indexOf(key) + step + keys.length) % keys.length]);
  }
  let timer = null,
    g = [],
    other = [],
    byLap,
    versus,
    series;
  const max = Math.max(
    ...rows.map((x) => x.lap_number + 1),
    ...(meta?.stints || []).map((s) => s.lap_end || 0),
  );
  const slider = $("#lap"),
    chart = $("#pacePlot"),
    detail = $("#detail");
  slider.max = max;
  function stop() {
    clearInterval(timer);
    timer = null;
    $("#play").textContent = "▶ Play";
  }
  function change(k) {
    stop();
    S.race = k;
    S.lap = null;
    S.current = null;
    S.driver = null;
    S.compare = "";
    window.dispatchEvent(new Event("hashchange"));
  }
  $("#race").onchange = (e) => change(e.target.value);
  const timingByLap = new Map();
  for (const row of rows) {
    const lap = row.lap_number + 1;
    if (!timingByLap.has(lap)) timingByLap.set(lap, []);
    timingByLap.get(lap).push(row);
  }
  for (const field of timingByLap.values())
    field.sort(
      (a, b) => a.target - b.target || a.driver_number - b.driver_number,
    );
  const tower = $("#tower");
  tower.onclick = (event) => {
    const row = event.target.closest("[data-driver]");
    if (!row) return;
    const driver = $("#driver");
    driver.value = row.dataset.driver;
    driver.dispatchEvent(new Event("change"));
    tower
      .querySelector('[aria-pressed="true"]')
      ?.focus({ preventScroll: true });
  };
  function updateTower(lap) {
    const field = timingByLap.get(lap) || [];
    $("#towerLap").textContent = "LAP " + lap;
    if (!field.length) {
      tower.innerHTML = "<p>No scored drivers on this lap.</p>";
      return;
    }
    const leader = field[0].target;
    tower.innerHTML = field
      .map((row, index) => {
        const driver = row.driver_number;
        const code = drivers.get(driver)?.name_acronym || "#" + driver;
        const gap = index ? signed(row.target - leader) + " s" : clock(leader);
        return (
          '<button data-driver="' +
          driver +
          '" aria-pressed="' +
          (driver === S.driver) +
          '" aria-label="' +
          esc(name(driver)) +
          " · rank " +
          (index + 1) +
          " · " +
          gap +
          '"><span>' +
          String(index + 1).padStart(2, "0") +
          "</span><strong>" +
          esc(code) +
          "</strong><b>" +
          gap +
          "</b></button>"
        );
      })
      .join("");
  }
  function selectLap(lap) {
    S.lap = Math.max(1, Math.min(max, +lap));
    slider.value = S.lap;
    updateTower(S.lap);
    if (replay && $("#follow").checked) drawChart();
    else mark(chart, S.lap);
    $("#counter").textContent =
      "LAP " + String(S.lap).padStart(2, "0") + " / " + max;
    $("#back").disabled = S.lap === 1;
    $("#next").disabled = S.lap === max;
    const x = (S.current = byLap.get(S.lap)),
      y = versus.get(S.lap),
      d = drivers.get(+S.driver);
    const pits = (meta?.pits || []).filter(
      (p) => p.driver_number === +S.driver && p.lap_number === S.lap,
    );
    const events = (meta?.events || []).filter((e) => e.lap_number === S.lap);
    detail.innerHTML =
      '<div class="kicker">Lap ' +
      S.lap +
      " / " +
      esc(d?.team_name || "Historical timing") +
      "</div><h3>" +
      esc(name(S.driver)) +
      "</h3>" +
      (x
        ? '<div class="big">' +
          clock(x.target) +
          "</div><p>Observed · " +
          esc(x.compound) +
          '</p><dl class="list"><dt>Forecast</dt><dd>' +
          clock(x.prediction) +
          "</dd><dt>Forecast − observed</dt><dd>" +
          signed(x.prediction - x.target) +
          " s</dd><dt>80% interval (s)</dt><dd>" +
          n(x.lower) +
          " – " +
          n(x.upper) +
          '</dd></dl><button id="useLap">Inspect forecast →</button>'
        : "<p>No scored target on this lap. The strip marks available observations.</p>") +
      (S.compare
        ? "<p>" +
          esc(name(S.compare)) +
          " · " +
          (y
            ? clock(y.target) +
              (x ? " (" + signed(y.target - x.target) + " s vs selected)" : "")
            : "No scored lap") +
          "</p>"
        : "") +
      [...pits.map(() => ({ message: "Reported pit lap" })), ...events]
        .map((e) => '<p class="event">' + esc(e.message) + "</p>")
        .join("");
    if (x)
      $("#useLap").onclick = () => {
        S.history = { lap: x.lap_number, a: x.lag3, b: x.lag2, c: x.last_lap };
        S.origin = { ...x, name: name(S.driver) };
        location.hash = "pace";
      };
    if (S.lap === max && timer) stop();
  }
  function play() {
    if (timer) return stop();
    if (S.lap === max) selectLap(1);
    $("#play").textContent = "Ⅱ Pause";
    timer = setInterval(() => selectLap(S.lap + 1), 1000 / S.speed);
  }
  $("#play").onclick = play;
  $("#speed").onchange = (e) => {
    S.speed = +e.target.value;
    if (timer) {
      stop();
      play();
    }
  };
  $("#back").onclick = () => selectLap(S.lap - 1);
  $("#next").onclick = () => selectLap(S.lap + 1);
  slider.oninput = () => selectLap(slider.value);
  function drawChart() {
    const throughLap = replay && $("#follow").checked;
    const displayed = throughLap
      ? series.map((s) => ({
          ...s,
          points: s.points.filter(([lap]) => lap <= S.lap),
        }))
      : series;
    const available = throughLap
      ? g.filter((x) => x.lap_number + 1 <= S.lap)
      : g;
    plot(chart, {
      series: displayed,
      axis: "Lap",
      unit: "Seconds",
      min: 1,
      max,
      cursor: S.lap,
      select: selectLap,
      band: $("#band").checked
        ? available.map((x) => [x.lap_number + 1, x.lower, x.upper])
        : [],
    });
  }
  function refresh() {
    stop();
    const laps = (id) =>
      rows
        .filter((x) => x.driver_number === +id)
        .sort((a, b) => a.lap_number - b.lap_number);
    g = laps(S.driver);
    other = laps(S.compare);
    byLap = new Map(g.map((x) => [x.lap_number + 1, x]));
    versus = new Map(other.map((x) => [x.lap_number + 1, x]));
    series = [
      { label: "Observed", points: g.map((x) => [x.lap_number + 1, x.target]) },
      {
        label: "Forecast",
        points: g.map((x) => [x.lap_number + 1, x.prediction]),
      },
    ];
    if (S.compare)
      series.push({
        label: name(S.compare),
        points: other.map((x) => [x.lap_number + 1, x.target]),
      });
    S.lap ??= g[Math.floor(g.length / 2)].lap_number + 1;
    if (!replay || !$("#follow").checked) drawChart();
    $("#ticks").innerHTML = Array.from(
      { length: max },
      (_, i) => '<i class="' + (byLap.has(i + 1) ? "scored" : "") + '"></i>',
    ).join("");
    $("#records").innerHTML = table(
      [
        "Lap",
        "Compound",
        "Observed (s)",
        "Forecast (s)",
        "80% interval (s)",
        "Error (s)",
      ],
      g.map((x) => [
        x.lap_number + 1,
        x.compound,
        n(x.target),
        n(x.prediction),
        n(x.lower) + " – " + n(x.upper),
        signed(x.prediction - x.target),
      ]),
    );
    const stints = (meta?.stints || []).filter(
      (x) => x.driver_number === +S.driver && x.lap_start && x.lap_end,
    );
    const events = [
      ...(meta?.events || []),
      ...(meta?.pits || [])
        .filter((x) => x.driver_number === +S.driver)
        .map((x) => ({
          ...x,
          message:
            "Pit lane" +
            (x.lane_duration == null ? "" : " · " + n(x.lane_duration) + " s"),
        })),
    ]
      .filter((e) => e.lap_number > 0 && e.lap_number <= max)
      .sort((a, b) => a.lap_number - b.lap_number);
    $("#events").innerHTML = meta
      ? '<h3>Tyre history</h3><div class="stints">' +
        stints
          .map(
            (x) =>
              '<button class="' +
              tyre(x.compound) +
              '" style="flex-grow:' +
              (x.lap_end - x.lap_start + 1) +
              '" data-lap="' +
              x.lap_start +
              '">' +
              tyre(x.compound) +
              " · " +
              x.lap_start +
              "–" +
              x.lap_end +
              "</button>",
          )
          .join("") +
        '</div><h3>Reported events</h3><div class="events">' +
        events
          .map(
            (e) =>
              '<button data-lap="' +
              e.lap_number +
              '">L' +
              e.lap_number +
              " · " +
              esc(e.message) +
              "</button>",
          )
          .join("") +
        '</div><p class="note">OpenF1 stint boundaries, pit laps and selected race-control messages are retrospective. Reported lap numbers can differ from driver timing.</p>'
      : "<p>Verified driver and event context unavailable. Scored laps remain available.</p>";
    for (const b of document.querySelectorAll("[data-lap]"))
      b.onclick = () => {
        stop();
        selectLap(b.dataset.lap);
        slider.focus();
      };
    selectLap(S.lap);
  }
  $("#driver").onchange = (e) => {
    S.driver = +e.target.value;
    if (+S.compare === S.driver) S.compare = "";
    $("#compare").parentElement.outerHTML = select(
      "compare",
      "Compare with",
      [["", "No comparison"], ...choices.filter(([id]) => id !== S.driver)],
      S.compare,
    );
    bindCompare();
    refresh();
  };
  function bindCompare() {
    $("#compare").onchange = (e) => {
      S.compare = e.target.value;
      refresh();
    };
  }
  bindCompare();
  $("#band").onchange = drawChart;
  if (replay) $("#follow").onchange = drawChart;
  refresh();
  return () => clearInterval(timer);
}
