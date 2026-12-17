import {
  $,
  state as S,
  get,
  api,
  esc,
  n,
  pct,
  clock,
  signed,
  stats,
  error,
} from "./core.js";
const pages = {
  home: "Home",
  mission: "Mission Control",
  replay: "Race Replay",
  telemetry: "Telemetry",
  pace: "Pace Forecast",
  strategy: "Strategy Lab",
  anomaly: "Anomalies",
  research: "Research",
};
const nav = $("#nav"),
  main = $("#main"),
  dialog = $("dialog");
nav.innerHTML = Object.entries(pages)
  .map(([k, v]) => `<a href="#${k}">${v}</a>`)
  .join("");
function menu(open) {
  nav.classList.toggle("open", open);
  $("#menu").setAttribute("aria-expanded", open);
}
$("#menu").onclick = () => menu(!nav.classList.contains("open"));
nav.onclick = () => menu(false);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    menu(false);
    $("#menu").focus();
  }
});
let version = 0,
  cleanup;
async function route() {
  const k = Object.hasOwn(pages, location.hash.slice(1))
      ? location.hash.slice(1)
      : "home",
    v = ++version;
  cleanup?.();
  cleanup = null;
  menu(false);
  dialog.close();
  document.title = pages[k] + " · APEX Intelligence";
  for (const a of nav.children)
    a.setAttribute("aria-current", a.hash === "#" + k ? "page" : "false");
  main.innerHTML =
    '<p class="loading" role="status">Loading ' + pages[k] + "…</p>";
  if (v > 1) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  main.dataset.page = k;
  try {
    if (k === "home") {
      const { render } = await import("./intro.js");
      if (v === version) cleanup = render(main);
      return;
    }
    const file = {
      mission: "race",
      replay: "race",
      telemetry: "signals",
      anomaly: "signals",
      pace: "analysis",
      strategy: "analysis",
      research: "analysis",
    }[k];
    const [r, module] = await Promise.all([
      get("research"),
      import("./" + file + ".js"),
    ]);
    if (v !== version) return;
    S.report = r;
    const dispose = await module.render(k, main, () => v === version);
    if (v === version) cleanup = dispose;
    else dispose?.();
  } catch (e) {
    if (v === version) {
      error(main, e);
      const b = document.createElement("button");
      b.textContent = "Retry";
      b.onclick = route;
      main.append(b);
    }
  }
}
window.addEventListener("hashchange", route);
$(".skip").onclick = (e) => {
  e.preventDefault();
  main.focus();
};
$("#close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientY < b.top ||
      e.clientY > b.bottom ||
      e.clientX > b.right
    )
      dialog.close();
  }
};
$("#engineer").onclick = () => {
  const onSignals = ["#telemetry", "#anomaly"].includes(location.hash);
  const x = S.current,
    brief = $("#brief"),
    scenario = { ...S.scenario };
  brief.innerHTML =
    "<p>Historical evidence and scenario tools. Choose a question to inspect its source.</p>" +
    (S.lap && !onSignals
      ? '<div class="kicker">Selected race lap</div><h3>' +
        esc(S.report.audit[S.race].circuit) +
        " · Driver " +
        S.driver +
        " · Lap " +
        S.lap +
        "</h3>" +
        (x
          ? stats({
              Observed: clock(x.target),
              Forecast: clock(x.prediction),
              "Error¹": signed(x.prediction - x.target) + " s",
            }) +
            "<p>¹ Forecast minus observed. The nominal 80% interval " +
            (x.target >= x.lower && x.target <= x.upper
              ? "included"
              : "missed") +
            " this lap. Source · screened-v3 replay.</p>"
          : "<p>No scored observation on this lap.</p>")
      : "") +
    (S.signalText && onSignals
      ? "<h3>Selected telemetry window</h3><p>" + esc(S.signalText) + "</p>"
      : "") +
    "<h3>Ask about the evidence</h3>" +
    Object.entries({
      pace: "How accurate was the model?",
      coverage: "How reliable was the interval?",
      anomalies: "What did the anomaly test show?",
      strategy: "Which submitted strategy was quickest?",
    })
      .map(([t, q]) => '<button data-topic="' + t + '">' + q + " →</button>")
      .join("") +
    '<p>Strategy uses the last submitted inputs or initial defaults. Unsubmitted edits are excluded.</p><article aria-live="polite"></article>';
  const out = brief.querySelector("article");
  let seq = 0;
  for (const b of brief.querySelectorAll("button"))
    b.onclick = async () => {
      const id = ++seq,
        topic = b.dataset.topic;
      out.textContent = "Checking evidence…";
      try {
        const a = await api("engineer", { topic, scenario });
        if (id !== seq) return;
        out.innerHTML =
          "<h3>" +
          esc(a.answer) +
          "</h3><p>Source · " +
          esc(a.source) +
          "</p><details><summary>Inspect evidence</summary><pre>" +
          esc(
            JSON.stringify(
              topic === "strategy"
                ? { scenario, result: a.evidence }
                : a.evidence,
              null,
              2,
            ),
          ) +
          "</pre></details>";
        out.scrollIntoView({ block: "nearest" });
      } catch (e) {
        if (id === seq) error(out, e);
      }
    };
  dialog.showModal();
};
route();
