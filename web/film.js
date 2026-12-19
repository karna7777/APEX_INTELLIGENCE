import { corner } from "./corner.js";
import { optics } from "./optics.js";
import { circuits } from "./circuits.js";
// A single reversible timeline keeps the image mask, particle field and data in sync.
const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
function phase(x, a, b) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
function along(points, t) {
  const i = t * (points.length - 1),
    a = points[Math.floor(i)],
    b = points[Math.ceil(i)];
  return [mix(a[0], b[0], i % 1), mix(a[1], b[1], i % 1)];
}
function path(ctx, points, close = false) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  if (close) ctx.closePath();
  ctx.stroke();
}

export function makeFilm(screen, repaint) {
  const pursuit = corner(repaint);
  const rig = screen.querySelector("#cameraRig");
  let lens,
    aimX = 0,
    aimY = 0,
    last = 0;
  const canvas = screen.querySelector("#dust"),
    ctx = canvas.getContext("2d");
  const [car, visor, pit, finish] = screen.querySelectorAll("img");
  let w,
    h,
    narrow,
    mouseX = 0,
    mouseY = 0,
    rows,
    key = "11428",
    cursor = 7,
    pixels;
  let seed = 729;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dust = Array.from({ length: 4200 }, () => ({
    x: random(),
    y: random(),
    z: random(),
    angle: random() * 6.28,
    size: random(),
  }));
  let slowFrames = 0,
    soft = false;
  function resolution(fast) {
    soft = fast;
    const budget = fast ? 410000 : 2400000;
    const ratio = Math.min(1.5, devicePixelRatio, Math.sqrt(budget / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  }
  function resize() {
    w = screen.clientWidth;
    h = screen.clientHeight;
    narrow = w / h < 1.08;
    resolution(false);
    pixels = null;
  }
  resize();
  function photograph() {
    if (!visor.naturalWidth) return;
    const source = document.createElement("canvas");
    source.width = 420;
    source.height = Math.round((420 * h) / w);
    const c = source.getContext("2d");
    const scale = Math.max(
      source.width / visor.naturalWidth,
      source.height / visor.naturalHeight,
    );
    const width = scale * visor.naturalWidth,
      height = scale * visor.naturalHeight;
    c.drawImage(
      visor,
      (source.width - width) * 0.72,
      (source.height - height) / 2,
      width,
      height,
    );
    pixels = c.getImageData(0, 0, source.width, source.height);
  }
  function sparks(p, dx, dy) {
    ctx.save();
    ctx.globalAlpha = 1 - phase(p, 0.72, 1.17);
    for (let i = 0; i < 160; i++) {
      const { x, y, z, angle, size } = dust[i];
      const depth = 0.25 + z * z * 2.2;
      const sx = w * (0.89 + (x - 0.45) * 0.29 + p * 0.3 * depth) + dx * depth;
      const sy = h * (0.61 + (y - 0.5) * 0.63 - 0.22 * p * depth) + dy * depth;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle * 0.22 - 0.91 - p * depth);
      if (i % 5 === 0) {
        ctx.fillStyle = "#161417dc";
        ctx.fillRect(0, 0, depth * size * 6, depth * size * 3);
      } else {
        ctx.fillStyle = i % 2 ? "#ffc289" : "#ff7733";
        ctx.fillRect(0, 0, depth * (1 + size * 3 + p * 7), depth * 0.92);
      }
      ctx.restore();
    }
    ctx.restore();
  }
  function chartPoints() {
    const left = narrow ? 0.125 : 0.079,
      right = 0.95;
    return rows
      .map((r, i) => [
        mix(left, right, i / 59) * w,
        (narrow ? 0.59 : 0.677) -
          ((r.speed - 100) / 220) * (narrow ? 0.175 : 0.261),
      ])
      .map(([x, y]) => [x, y * h]);
  }
  function chart(points, opacity) {
    ctx.save();
    ctx.globalAlpha = opacity;
    const x = points[0][0],
      end = points.at(-1)[0];
    ctx.font = "12px ui-monospace, monospace";
    ctx.fillStyle = "#d8d9da";
    ctx.strokeStyle = "#ffffff37";
    ctx.lineWidth = 1;
    for (const v of [100, 200, 300]) {
      const y =
        h *
        ((narrow ? 0.59 : 0.677) -
          ((v - 100) / 220) * (narrow ? 0.175 : 0.261));
      path(ctx, [
        [x, y],
        [end, y],
      ]);
      ctx.fillText(v, x - 29, y + 4);
    }
    ctx.fillText("MEAN SPEED  /  KM/H", x, h * (narrow ? 0.396 : 0.398));
    ctx.fillText("0 s", x, h * (narrow ? 0.59 : 0.677) + 22);
    ctx.fillText("295 s", end - 36, h * (narrow ? 0.59 : 0.677) + 22);
    const base = h * (narrow ? 0.59 : 0.677);
    const wash = ctx.createLinearGradient(0, h * 0.41, 0, base);
    wash.addColorStop(0, "#ff683972");
    wash.addColorStop(1, "#ff683900");
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.moveTo(x, base);
    for (const [a, b] of points) ctx.lineTo(a, b);
    ctx.lineTo(end, base);
    ctx.fill();
    ctx.strokeStyle = "#ff6938";
    ctx.lineWidth = 2.3;
    path(ctx, points);
    const [cx, cy] = points[cursor];
    ctx.strokeStyle = "#fff9";
    ctx.lineWidth = 1;
    path(ctx, [
      [cx, h * 0.415],
      [cx, h * (narrow ? 0.59 : 0.677)],
    ]);
    ctx.fillStyle = "#ff6a3852";
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    const label = cursor * 5 + "–" + (cursor + 1) * 5 + " s";
    ctx.fillText(label, end - 72, h * (narrow ? 0.396 : 0.398));
    ctx.restore();
  }
  // Project the geographic outline as a tabletop. The mouse changes the viewing angle.
  function mapPoints(p, dx, dy) {
    const geo = circuits[key],
      xs = geo.map((a) => a[0]),
      ys = geo.map((a) => a[1]);
    const midX = (Math.min(...xs) + Math.max(...xs)) / 2,
      midY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const a = (p - 3) * 1.35 + dx * 0.025 - 0.35;
    const xy = geo.map(([lon, lat]) => {
      const x = lon - midX,
        y = lat - midY;
      return [
        x * Math.cos(a) - y * Math.sin(a),
        (x * Math.sin(a) + y * Math.cos(a)) * (0.68 + dy * 0.013),
      ];
    });
    const scale = Math.min(
      ((narrow ? 0.75 : 0.48) * w) /
        Math.max(...xy.map(([x]) => Math.abs(x) * 2)),
      (h * (narrow ? 0.245 : 0.49)) /
        Math.max(...xy.map(([, y]) => Math.abs(y) * 2)),
    );
    return xy.map(([x, y]) => {
      const perspective = scale / (1 - ((y * scale) / h) * 0.65);
      return [
        w * (narrow ? 0.5 : 0.693) + x * perspective,
        h * (narrow ? 0.585 : 0.49) + y * perspective,
      ];
    });
  }
  function circuit(points, opacity) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.globalAlpha = opacity;
    // A projected station grid stays behind the circuit, never over the selector.
    ctx.strokeStyle = "#c6ddff1a";
    ctx.lineWidth = 1;
    const top = h * (narrow ? 0.42 : 0.2),
      bottom = h * (narrow ? 0.75 : 0.84);
    const left = w * (narrow ? 0.04 : 0.407),
      right = w * 0.97;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const y = mix(top, bottom, t * t * 0.48 + t * 0.52);
      path(ctx, [
        [left, y],
        [right, y],
      ]);
      path(ctx, [
        [mix(left, right, 0.13 + t * 0.74), top],
        [mix(left, right, t), bottom],
      ]);
    }
    for (let d = 10; d >= 0; d--) {
      ctx.strokeStyle = d === 0 ? "#f3ede3" : d === 1 ? "#fa511c" : "#552314";
      ctx.lineWidth = d === 0 ? 3 : 7;
      ctx.save();
      ctx.translate(0, d);
      path(ctx, points, true);
      ctx.restore();
    }
    const [x, y] = points[0];
    ctx.fillStyle = "#ff5118";
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function particles(p, graph, route) {
    if (p >= 1.91 && p <= 2.18) return;
    if (!pixels) photograph();
    const amount = phase(p, 1.07, 1.91),
      curl = phase(p, 2.18, 2.86);
    const scatter =
      Math.sin(amount * Math.PI) + 0.45 * Math.sin(curl * Math.PI);
    const count = narrow ? 2050 : dust.length;
    const opacity = phase(p, 1.04, 1.23) * (1 - phase(p, 2.78, 3.03));
    ctx.save();
    ctx.globalAlpha = opacity;
    for (let i = 0; i < count; i++) {
      const particle = dust[i];
      const { x, y, z, angle, size } = particle;
      const t = i / count;
      let tx = x * w,
        ty = y * h;
      if (graph) {
        const [gx, gy] = along(graph, t);
        tx = mix(tx, gx, amount);
        ty = mix(ty, gy, amount);
      }
      if (route && curl) {
        const [rx, ry] = along(route, t);
        tx = mix(tx, rx, curl);
        ty = mix(ty, ry, curl);
      }
      const turbulence = angle + amount * 3 + curl * 5;
      tx += Math.cos(turbulence) * scatter * z * w * 0.21;
      ty += Math.sin(turbulence) * scatter * z * h * 0.32;
      const length = 1 + size * scatter * 3;
      if (amount < 0.76 && pixels) {
        const j =
          4 *
          (Math.floor(y * pixels.height) * pixels.width +
            Math.floor(x * pixels.width));
        const rgb = pixels.data;
        ctx.fillStyle = `rgb(${rgb[j]},${rgb[j + 1]},${rgb[j + 2]})`;
      } else ctx.fillStyle = i % 5 ? "#ff6031" : "#fff1cf";

      ctx.fillRect(tx, ty, length, length);
    }
    ctx.restore();
  }
  function paint(cue, reduced, position, traveling) {
    const now = performance.now();
    // Drop only the background raster budget on sustained slow frames.
    // Controls and type stay native resolution; restore fine detail at rest.
    if (!reduced && traveling && position < 1.84) {
      if (now - last > 32 && now - last < 1000) slowFrames++;
      else if (!soft) slowFrames = Math.max(0, slowFrames - 1);
      if (!soft && slowFrames >= 3) resolution(true);
    } else {
      if (soft) resolution(false);
      slowFrames = 0;
    }
    const inertia = 1 - Math.exp(-Math.min(40, now - last) / 90);
    last = now;
    mouseX += inertia * (aimX - mouseX);
    mouseY += inertia * (aimY - mouseY);
    const moving =
      !reduced && Math.abs(mouseX - aimX) + Math.abs(mouseY - aimY) > 0.001;
    if (position > 0 && position < 2) pursuit.load();
    const shot = position < 2 ? position : cue;
    if (shot >= 0.45 && shot <= 1.61 && pursuit.ready()) {
      ctx.clearRect(0, 0, w, h);
    } else {
      const filmTime =
        shot < 1
          ? shot * 0.93
          : shot < 2
            ? 0.85 + 0.15 * phase(shot, 1.62, 2)
            : shot - 1;
      render(filmTime, reduced);
    }
    pursuit.paint(
      ctx,
      w,
      h,
      shot,
      reduced ? 0 : mouseX * 12,
      reduced ? 0 : mouseY * 9,
    );
    return moving;
  }
  function render(p, reduced) {
    const dx = reduced ? 0 : mouseX * 16,
      dy = reduced ? 0 : mouseY * 11;
    const push = phase(p, 0, 0.94),
      dissolve = phase(p, 1.04, 1.83);
    const cut = phase(p, 0.45, 0.85);
    car.style.opacity = 1 - cut;
    car.style.transform = `translate3d(${dx - push * w * 0.057}px,${dy + push * h * 0.085}px,0) scale(${1.025 + push * 2.25})`;
    visor.style.opacity = cut * (1 - phase(p, 1.53, 1.82));
    visor.style.transform = `translate3d(${dx * 0.6}px,${dy * 0.4}px,0) scale(${1.02 + (1 - push) * 0.34})`;
    visor.style.maskImage = dissolve
      ? `linear-gradient(113deg,transparent ${dissolve * 145 - 40}%,black ${dissolve * 145}%)`
      : "";
    const toPit = phase(p, 3.28, 3.92),
      out = phase(p, 4.18, 4.87);
    pit.style.opacity = toPit * (1 - out);
    pit.style.transform = `scale(${1.045 + 1.6 * (1 - toPit) + 0.42 * out}) rotate(${(1 - toPit) * -42 + out * 12}deg) translateX(${dx}px)`;
    finish.style.opacity = out * 0.77;
    finish.style.transform = `scale(${1.025 + (1 - out) * 0.58}) translateX(${dx}px)`;
    // Keep a faint photographic trace below the signal, then open the grid.
    const trace = 0.15 * phase(p, 1.42, 1.88) * (1 - phase(p, 2.15, 2.82));
    const ratio = w / h;
    const usePlate =
      !reduced &&
      !soft &&
      (p >= 1 || ratio <= 0.75 || (ratio >= 1.5 && ratio < 2));
    if (
      usePlate &&
      lens === undefined &&
      car.naturalWidth &&
      (p > 0 || aimX !== 0 || aimY !== 0)
    ) {
      try {
        lens = optics(rig);
      } catch {
        lens = null;
      }
    }
    if (usePlate && lens?.available()) {
      try {
        lens.start(w, h, dx, dy);
        lens.layer(
          car,
          1 - cut,
          1.025 + push * 2.25,
          dx - push * w * 0.057,
          dy + push * h * 0.085,
          0.5,
          0.54,
          0.51,
          push,
        );
        lens.layer(
          visor,
          cut * (1 - phase(p, 1.53, 1.82)),
          1.02 + (1 - push) * 0.34,
          dx * 0.6,
          dy * 0.4,
          0.72,
          0.72,
          0.51,
          1 - push,
          dissolve,
        );
        lens.layer(visor, trace, 1.15, dx, dy, 0.72, 0.72, 0.51, 1);
        lens.layer(
          pit,
          toPit * (1 - out),
          1.045 + 1.6 * (1 - toPit) + 0.42 * out,
          dx,
          dy,
          0.65,
          0.68,
          0.48,
          1 - toPit + out,
          out,
        );
        lens.layer(
          finish,
          out * 0.94,
          1.025 + (1 - out) * 0.58,
          dx,
          dy,
          0.65,
          0.69,
          0.58,
          1 - out,
        );
      } catch {
        lens.dispose();
        lens = null;
      }
    } else {
      rig.classList.remove("graded");
      if (trace && dissolve === 1) {
        visor.style.opacity = trace;
        visor.style.maskImage = "";
      }
    }
    ctx.clearRect(0, 0, w, h);
    if (p < 1.17) sparks(p, dx, dy);
    if (p <= 1 || p >= 3.95) return;
    const graph = p < 3.03 && rows && chartPoints(),
      route = p > 2.18 && mapPoints(p, dx, dy);
    if (!reduced && p < 3.03) particles(p, graph, route);
    if (graph && p < 2.58)
      chart(graph, phase(p, 1.68, 1.94) * (1 - phase(p, 2.19, 2.5)));
    if (route && p > 2.58) circuit(route, phase(p, 2.61, 2.92) * (1 - toPit));
  }
  function hit(x, y) {
    if (!rows) return null;
    const points = chartPoints();
    const start = points[0][0],
      end = points.at(-1)[0];
    const inside = y >= h * 0.405 && y <= h * (narrow ? 0.62 : 0.71);
    if (!inside || x < start || x > end) return null;
    return Math.round(((x - start) / (end - start)) * (rows.length - 1));
  }
  return {
    warm: pursuit.load,
    dispose() {
      pursuit.dispose();
      lens?.dispose();
    },
    paint,
    resize,
    hit,
    point(x, y) {
      aimX = x;
      aimY = y;
    },
    track(k) {
      key = k;
    },
    samples(data) {
      rows = data;
    },
    cursor(i) {
      cursor = i;
    },
  };
}
