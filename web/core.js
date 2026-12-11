export const $ = (s) => document.querySelector(s),
  esc = (x) =>
    String(x ?? "—").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  n = (v, d = 3) =>
    v == null || !Number.isFinite(+v) ? "—" : Number(v).toFixed(d),
  pct = (v) => n(v * 100, 1) + "%",
  signed = (x) => (x > 0 ? "+" : "") + n(x),
  clock = (x) => {
    const ms = Math.round(x * 1000);
    return (
      Math.floor(ms / 60000) +
      ":" +
      ((ms % 60000) / 1000).toFixed(3).padStart(6, "0")
    );
  };
export const names = {
  relative: "Relative pace",
  blend: "Half correction",
  median: "Three-lap median",
  persistence: "Previous lap",
};
export const state = {
  race: "11420",
  driver: null,
  lap: null,
  compare: "",
  speed: 1,
  scenario: { pace: 90, laps: 20, wear: 0.12, gain: 0.6, pit: 21, noise: 1 },
  tele: {},
  history: null,
};
export async function api(path, body) {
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
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw Error(
      typeof err.detail === "string"
        ? err.detail
        : "Unable to load " + path + ". Check inputs and local data.",
    );
  }
  return res.json();
}
const cache = new Map();
export function get(path) {
  if (!cache.has(path))
    cache.set(
      path,
      api(path).catch((e) => {
        cache.delete(path);
        throw e;
      }),
    );
  return cache.get(path);
}
export const select = (id, label, items, value) =>
  "<label>" +
  esc(label) +
  '<select id="' +
  id +
  '">' +
  items
    .map(
      ([v, t]) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (String(v) === String(value) ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("") +
  "</select></label>";
export const field = (key, label, v, min, max, step = "any") =>
  "<label>" +
  esc(label) +
  '<input required type="number" name="' +
  key +
  '" value="' +
  esc(v) +
  '" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '"></label>';
export const table = (heads, rows) =>
  '<div class="scroll" tabindex="0" role="region" aria-label="' +
  esc(heads.join(", ")) +
  '"><table><thead><tr>' +
  heads.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) =>
        "<tr>" + row.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
export const stats = (obj) =>
  '<dl class="stats">' +
  Object.entries(obj)
    .map(
      ([k, v]) => "<div><dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd></div>",
    )
    .join("") +
  "</dl>";
export const heading = (tag, title, copy) =>
  '<div class="heading"><div class="kicker">' +
  esc(tag) +
  "</div><h1>" +
  esc(title) +
  "</h1><p>" +
  esc(copy) +
  "</p></div>";
export function error(el, e) {
  el.innerHTML = '<p class="error" role="alert">' + esc(e.message) + "</p>";
}
export const values = (form) =>
  Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, Number(v)]));
export function ranking(items, unit = "s") {
  const max = Math.max(...items.map((x) => Math.abs(x[1])), 0.0001);
  return (
    '<div class="ranking">' +
    items
      .map(
        ([k, v, chosen]) =>
          '<div class="' +
          (chosen ? "chosen" : "") +
          '"><span>' +
          esc(k) +
          "</span><b>" +
          n(v) +
          " " +
          esc(unit) +
          '</b><i style="width:' +
          (100 * Math.abs(v)) / max +
          '%"></i></div>',
      )
      .join("") +
    "</div>"
  );
}
