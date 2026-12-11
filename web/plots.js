import { esc, n } from "./core.js";
// Shared integer domain. Missing samples break lines, including the interval ribbon.
const configs = new WeakMap();
const resize = new ResizeObserver((entries) => {
  for (const { target } of entries)
    if (target.isConnected) draw(target);
    else resize.unobserve(target);
});
export function plot(el, config) {
  configs.set(el, config);
  el.classList.add("plot");
  resize.observe(el);
  draw(el);
}
export function mark(el, x) {
  const c = configs.get(el);
  if (!c?.X) return;
  c.cursor = x;
  const line = el.querySelector(".cursor");
  const px = c.X(x);
  line.setAttribute("transform", "translate(" + px + " 0)");
  line.style.visibility = x < c.min || x > c.max ? "hidden" : "visible";
  const labels = [];
  for (let i = 0; i < c.series.length; i++) {
    const s = c.series[i],
      p = s.points.find((p) => p[0] === x),
      dot = line.querySelectorAll("circle")[i];
    dot.style.display = p ? "" : "none";
    if (p) {
      dot.setAttribute("cy", c.Y(p[1]));
      labels.push(s.label + " " + n(p[1], c.digits ?? 3) + " " + c.unit);
    }
  }
  const text =
    c.axis + " " + x + "  ·  " + (labels.join("   /   ") || "No observation");
  el.querySelector("output").textContent = text;
  el.querySelector("svg").setAttribute("aria-valuenow", x);
  el.querySelector("svg").setAttribute("aria-valuetext", text);
}
function runs(points, step = 1) {
  const groups = [];
  for (const p of points) {
    let g = groups.at(-1);
    if (!g || p[0] !== g.at(-1)[0] + step) {
      g = [];
      groups.push(g);
    }
    g.push(p);
  }
  return groups;
}
function draw(el) {
  const c = configs.get(el),
    w = Math.floor(el.clientWidth);
  if (!w) return;
  const { series, min, max, band = [], reference, axis, unit } = c,
    h = c.height || 236,
    L = 58,
    R = w - 16,
    T = 18,
    B = h - 32;
  const all = [
    ...series.flatMap((s) => s.points.map((p) => p[1])),
    ...band.flatMap((p) => p.slice(1)),
  ];
  if (reference != null) all.push(reference);
  const empty = all.length === 0;
  const low = empty ? 0 : Math.min(...all),
    high = empty ? 1 : Math.max(...all),
    pad = Math.max((high - low) * 0.1, 0.05);
  const lo = low - pad,
    hi = high + pad;
  const X = (c.X = (x) => L + ((R - L) * (x - min)) / (max - min || 1)),
    Y = (c.Y = (y) => B - ((B - T) * (y - lo)) / (hi - lo));
  const xy = (p, i = 1) => X(p[0]) + "," + Y(p[i]);
  let svg = empty
    ? '<text x="50%" y="50%" text-anchor="middle">No scored observations in this range</text>'
    : "";
  for (let i = 0; !empty && i <= 4; i++) {
    const y = lo + ((hi - lo) * i) / 4;
    svg +=
      '<path class="grid" d="M' +
      L +
      " " +
      Y(y) +
      "H" +
      R +
      '"/><text x="' +
      (L - 8) +
      '" y="' +
      (Y(y) + 4) +
      '" text-anchor="end">' +
      n(y, hi - lo < 1 ? 2 : 1) +
      "</text>";
  }
  const ticks = Math.min(max - min, Math.max(2, Math.floor(w / 78)));
  for (let i = 0; i <= ticks; i++) {
    let x = Math.round(min + ((max - min) * i) / (ticks || 1));
    svg +=
      '<text x="' +
      X(x) +
      '" y="' +
      (B + 20) +
      '" text-anchor="middle">' +
      x +
      "</text>";
  }
  for (const g of runs(band)) {
    if (g.length === 1) {
      const [lap, lower, upper] = g[0],
        x = X(lap),
        bottom = Y(lower),
        top = Y(upper);
      svg +=
        '<path class="whisker" d="M' +
        x +
        " " +
        top +
        "V" +
        bottom +
        "M" +
        (x - 5) +
        " " +
        top +
        "h10M" +
        (x - 5) +
        " " +
        bottom +
        'h10"/>';
      continue;
    }
    svg +=
      '<polygon class="band" points="' +
      [
        ...g.map((p) => xy(p, 1)),
        ...g
          .slice()
          .reverse()
          .map((p) => xy(p, 2)),
      ].join(" ") +
      '"/>';
  }
  if (reference != null)
    svg +=
      '<path class="reference" d="M' + L + " " + Y(reference) + "H" + R + '"/>';
  series.forEach((s, i) => {
    for (const g of runs(s.points, c.step)) {
      svg +=
        '<polyline class="line s' +
        i +
        '" points="' +
        g.map((p) => xy(p)).join(" ") +
        '"/>';
      for (const p of g)
        svg +=
          '<circle class="dot s' +
          i +
          '" cx="' +
          X(p[0]) +
          '" cy="' +
          Y(p[1]) +
          '" r="' +
          (p[2] ? 5 : g.length === 1 ? 3 : 1.8) +
          '"/>';
    }
  });
  svg +=
    '<g class="cursor"><path d="M0 ' +
    T +
    "V" +
    B +
    '"/>' +
    series.map((_, i) => '<circle class="dot s' + i + '" r="4.5"/>').join("") +
    "</g>";
  const focused = el.contains(document.activeElement);
  el.innerHTML =
    '<div class="legend"><b>' +
    esc(unit) +
    " / " +
    esc(axis) +
    "</b>" +
    series
      .map((s, i) => '<span class="s' + i + '">' + esc(s.label) + "</span>")
      .join("") +
    (band.length ? '<span class="bounds">80% interval</span>' : "") +
    (reference != null
      ? '<span class="ref">' +
        esc(c.refLabel || "Reference") +
        " " +
        n(reference) +
        "</span>"
      : "") +
    '</div><svg tabindex="0" role="slider" aria-label="' +
    esc(c.label || axis) +
    '" aria-valuemin="' +
    min +
    '" aria-valuemax="' +
    max +
    '" viewBox="0 0 ' +
    w +
    " " +
    h +
    '">' +
    svg +
    '</svg><output aria-live="off"></output>';
  const node = el.querySelector("svg");
  const choose = (x) => {
    x = Math.min(
      max,
      Math.max(min, Math.round(x / (c.step || 1)) * (c.step || 1)),
    );
    if (c.select) c.select(x);
    else mark(el, x);
  };
  const pointer = (e) => {
    const rect = node.getBoundingClientRect();
    choose(
      Math.round(
        min +
          ((((e.clientX - rect.left) * w) / rect.width - L) / (R - L)) *
            (max - min),
      ),
    );
  };
  node.onpointerdown = pointer;
  node.onpointermove = (e) => {
    if (e.buttons || (c.hover && e.pointerType === "mouse")) pointer(e);
  };
  node.onkeydown = (e) => {
    const keys = {
      ArrowLeft: c.cursor - (c.step || 1),
      ArrowDown: c.cursor - (c.step || 1),
      ArrowRight: c.cursor + (c.step || 1),
      ArrowUp: c.cursor + (c.step || 1),
      Home: min,
      End: max,
    };
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault();
      choose(keys[e.key]);
    }
  };
  mark(el, Math.min(max, Math.max(min, c.cursor ?? min)));
  if (focused) node.focus({ preventScroll: true });
}
