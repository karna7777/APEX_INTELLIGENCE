// Orthographic pursuit shot. Distances are in metres. This is a choreographed
// illustration, independent of the recorded telemetry and race archives.
const tau = 2 * Math.PI;
const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (x, width) => Math.exp(-((x / width) ** 2));

// A tightening right hand bend. Separate travel direction and body yaw so
// the tail can rotate out and settle again without the car spinning in place.
function pose(t) {
  const angle = (t - 0.52) * 2.16,
    radius = 19.7 - 2.75 * bell(t - 0.51, 0.31);
  const radialSpeed = ((5.5 * (t - 0.51)) / 0.31 ** 2) * bell(t - 0.51, 0.31);
  const heading = angle + Math.atan2(-radialSpeed, radius * 2.16);
  const slip = 0.36 * bell(t - 0.49, 0.14) - 0.115 * bell(t - 0.694, 0.085);
  return {
    x: -radius * Math.cos(angle),
    y: -radius * Math.sin(angle),
    yaw: heading + slip,
  };
}
function tyre(p, side) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return [p.x + side * 0.735 * c - 1.76 * s, p.y + side * 0.735 * s + 1.76 * c];
}
function wash(c, x, y, r, colour) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, colour.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function stripe(c, radius, width, colour, from = -1.7, to = 1.7) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.beginPath();
  c.arc(0, 0, radius, Math.PI + from, Math.PI + to);
  c.stroke();
}
function surface(c, tile) {
  c.fillStyle = "#343941";
  c.fillRect(-42, -38, 80, 76);
  // Rubbered-in lines on approach, edge paint and alternating kerb blocks.
  for (let i = 0; i < 37; i++) {
    const offset = Math.sin(i * 51) * 0.6 + (i % 2) * 1.56;
    stripe(c, 17.5 + offset, 0.024 + (i % 4) * 0.017, "#05070a24");
  }
  for (const r of [15.79, 25.2]) stripe(c, r, 0.17, "#eee5d6");
  stripe(c, 11.9, 7.54, "#191d21");
  stripe(c, 31, 11.4, "#14191f");
  stripe(c, 14.22, 1.16, "#bd3920");
  stripe(c, 15.17, 1.04, "#f4e5d4");
  stripe(c, 25.51, 0.35, "#d43b19");
  for (let i = -23; i < 23; i++) {
    if (i % 2) stripe(c, 15.17, 1.04, "#ed3915", i * 0.071, (i + 1) * 0.071);
    stripe(c, 15.17, 1.04, "#130d0a70", i * 0.071, i * 0.071 + 0.0017);
  }
  stripe(c, 14.63, 0.065, "#110e0cba");
  stripe(c, 13.94, 0.07, "#faad73");
  // Tile the surface in world coordinates, including over the paint.
  if (tile) {
    c.save();
    c.scale(0.009, 0.009);
    c.fillStyle = tile;
    c.globalCompositeOperation = "overlay";
    c.globalAlpha = 0.77;
    c.fillRect(-4700, -4300, 9000, 8600);
    c.restore();
  }
  c.save();
  c.globalCompositeOperation = "screen";
  wash(c, -17, -2, 7, "#b0c7ea42");
  wash(c, -14, 9, 5, "#f45d2840");
  wash(c, -16, -13, 6, "#8ba7d342");
  c.restore();
}
function plume() {
  const atlas = document.createElement("canvas");
  atlas.width = atlas.height = 128;
  const c = atlas.getContext("2d");
  wash(c, 64, 64, 64, "#dae2ec88");
  return atlas;
}

export function corner(repaint) {
  const car = new Image(),
    asphalt = new Image();
  let seed = 93,
    road,
    shadow,
    started = false,
    active = true;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const drops = Array.from({ length: 225 }, () => [
    rand(),
    rand() - 0.5,
    rand(),
  ]);
  const fog = plume();
  // Bake static paint, pavement, lighting and the contact shadow once.
  // Large animated blend layers otherwise stall software canvas renderers.
  function bake() {
    if (asphalt.naturalWidth && !road) {
      road = document.createElement("canvas");
      const scale = innerWidth < 760 ? 30 : 44;
      road.width = 44 * scale;
      road.height = 60 * scale;
      const c = road.getContext("2d", { alpha: false });
      c.scale(scale, scale);
      c.translate(36, 30);
      surface(c, c.createPattern(asphalt, "repeat"));
    }
    if (car.naturalWidth && !shadow) {
      shadow = document.createElement("canvas");
      shadow.width = 148;
      shadow.height = 340;
      const c = shadow.getContext("2d");
      c.shadowColor = "#020308e0";
      c.shadowBlur = 7;
      c.shadowOffsetX = -202;
      c.shadowOffsetY = 3;
      c.drawImage(car, 222, 25, 104, 291);
    }
  }
  function load() {
    if (started) return;
    started = true;
    for (const [im, name] of [
      [car, "overhead"],
      [asphalt, "asphalt"],
    ]) {
      im.decoding = "async";
      im.onload = () => {
        if (active) {
          bake();
          repaint();
        }
      };
      im.src = "/assets/" + name + ".webp";
    }
  }
  function trail(c, t, side) {
    const length = 0.3;
    c.beginPath();
    for (let i = 0; i <= 42; i++) {
      const pt = tyre(pose(t - (length * i) / 42), side);
      c.lineTo(...pt);
    }
    c.lineWidth = 0.31;
    c.strokeStyle = "#05090f86";
    c.stroke();
    c.strokeStyle = "#91a1b055";
    c.lineWidth = 0.02;
    c.stroke();
    // Each particle comes from a previous contact patch. Rewinding the
    // scroll therefore reconstructs the wake exactly, even after a seek.
    const intensity = 0.36 + 0.78 * bell(t - 0.56, 0.22);
    c.save();
    c.globalCompositeOperation = "lighter";
    const history = Array.from({ length: 96 }, (_, i) =>
      tyre(pose(t - i * 0.0021), side),
    );
    for (const [delay, spread, z] of drops) {
      const a = (delay + t * 4.5 + 1) % 1;
      const [x, y] = history[Math.floor(a * 95)];
      const px = x + spread * a * (2 + intensity * 2) + side * a * 0.48;
      const py = y + (z - 0.5) * 0.66 * a;
      if (z > 0.86) {
        const size = 0.4 + a * 2.6;
        c.globalAlpha = (1 - a) * intensity * 0.2;
        c.drawImage(fog, px - size / 2, py - size / 2, size, size);
      } else {
        c.globalAlpha = (1 - a) * z * 0.81;
        c.fillStyle = z < 0.78 ? "#c4d4ea" : "#ff6d22";
        c.fillRect(px, py, 0.006 + 0.018 * z, 0.01 + 0.047 * z);
      }
    }
    c.restore();
  }
  // The axle pivots independently of the body. A small opposite steering
  // input arrests the slide before the front wheels point into the exit.
  function drawCar(c, t) {
    const steering =
      0.087 - 0.23 * bell(t - 0.49, 0.123) + 0.04 * bell(t - 0.68, 0.1);
    // Source rectangles in the overhead plate, expressed in vehicle metres.
    const tyreWidth = 0.47,
      tyreHeight = 0.812,
      axle = -1.65;
    const wheelX = 0.727;
    c.save();
    if (shadow) c.drawImage(shadow, -1.48, -3.4, 2.96, 6.8);
    c.beginPath();
    c.rect(-2, -4, 4, 8);
    for (const side of [-1, 1])
      c.rect(
        side * wheelX - tyreWidth / 2,
        axle - tyreHeight / 2,
        tyreWidth,
        tyreHeight,
      );
    c.clip("evenodd");
    c.drawImage(car, -1.04, -2.91, 2.08, 5.82);
    c.restore();
    const sx = car.naturalWidth / 2.08,
      sy = car.naturalHeight / 5.82;
    for (const side of [-1, 1]) {
      const x = side * wheelX;
      c.save();
      c.translate(x, axle);
      c.rotate(steering);
      c.drawImage(
        car,
        (x + 1.04 - tyreWidth / 2) * sx,
        (axle + 2.91 - tyreHeight / 2) * sy,
        tyreWidth * sx,
        tyreHeight * sy,
        -tyreWidth / 2,
        -tyreHeight / 2,
        tyreWidth,
        tyreHeight,
      );
      c.restore();
    }
  }
  function paint(c, w, h, position, dx, dy) {
    if (position <= 0.13 || position >= 1.84 || !car.naturalWidth) return;

    const t = (position - 0.24) / 1.48;
    const narrow = w / h < 1.08;
    const entry = ease(0.21, 0.64, position),
      exit = ease(1.38, 1.84, position);
    const u = ease(0.13, 0.45, position),
      v = ease(1.61, 1.84, position);
    const p = pose(t);
    const zoom =
      Math.min(w * 0.162, h * (narrow ? 0.081 : 0.117)) *
      (1.04 - 0.19 * Math.cos(t * tau - 1.7) + exit * 3.8);
    const cx =
      w *
        ((narrow ? 0.51 : 0.626) +
          (0.49 - t) * 0.15 -
          0.059 * bell(t - 0.42, 0.19) +
          0.49 * (1 - entry) +
          exit * 0.085) +
      dx;
    const cy =
      h *
        ((narrow ? 0.572 : 0.5) +
          0.68 * (1 - entry) -
          0.1 * (t - 0.5) +
          exit * 0.07) +
      dy;
    const pan =
      -0.32 +
      0.51 * bell(t - 0.55, 0.29) +
      0.29 * ease(0.52, 0.89, t) -
      0.1 * t;
    c.save();
    // A diagonal shutter follows the passing front wing.
    if (u < 1) {
      const edge = (1.36 - 1.36 * u) * w;
      c.beginPath();
      c.moveTo(edge, 0);
      c.lineTo(w, 0);
      c.lineTo(w, h);
      c.lineTo(edge - 0.36 * w, h);
      c.closePath();
      c.clip();
    }
    c.save();
    c.translate(cx, cy);
    c.scale(zoom, zoom);
    c.rotate(pan);
    c.translate(-p.x, -p.y);
    if (road) {
      c.fillStyle = "#101318";
      c.fillRect(-70, -70, 140, 140);
      c.drawImage(road, -36, -30, 44, 60);
    } else surface(c, null);
    trail(c, t, -1);
    trail(c, t, 1);
    c.translate(p.x, p.y);
    c.rotate(p.yaw);
    wash(c, 0, 2.72, 1.68, "#ff380079");
    c.fillStyle = "#ff381d";
    c.fillRect(-0.086, 2.58, 0.172, 0.28);
    drawCar(c, t);
    c.restore();
    // Bank of lights rakes across the chassis at corner exit.
    const light = c.createLinearGradient(0, 0, 0.9 * w, 0.34 * h);
    const at = 1.6 - 1.92 * t;
    for (let i = 0; i <= 32; i++) {
      const a = 0.28 * bell(i / 32 - at, 0.05) + 0.07 * bell(i / 32 - at, 0.2);
      light.addColorStop(i / 32, "rgba(207,225,252," + a + ")");
    }
    c.fillStyle = light;
    c.fillRect(0, 0, w, h);
    const g = c.createRadialGradient(
      cx,
      cy,
      h * 0.13,
      cx,
      cy,
      Math.max(w, h) * 0.72,
    );
    g.addColorStop(0, "#090b1000");
    g.addColorStop(1, "#020305e6");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    if (u < 1) {
      c.strokeStyle = "#ff7136";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo((1.36 - 1.36 * u) * w, 0);
      c.lineTo((1 - 1.36 * u) * w, h);
      c.stroke();
    }
    if (v > 0) {
      c.globalCompositeOperation = "destination-out";
      c.globalAlpha = v;
      c.fillStyle = "black";
      c.fillRect(0, 0, w, h);
    }
    c.restore();
  }
  return {
    load,
    paint,
    ready: () => !!car.naturalWidth,
    dispose() {
      active = false;
      if (road) road.width = 0;
      if (shadow) shadow.width = 0;
      car.onload = asphalt.onload = null;
    },
  };
}
