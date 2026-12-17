import * as T from "./assets/three.module.min.js";

// Original illustrative single-seater. X runs from the front wing to the tail.
export function buildCar() {
  const car = new T.Group();
  const paint = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    });
  const red = paint(0xbe0914, 0.48, 0.24);
  const carbon = paint(0x15161b, 0.42, 0.36);
  const rubber = paint(0x151519, 0.06, 0.68);
  const alloy = paint(0x60646b, 0.85, 0.25);
  const chalk = paint(0xe9e5de, 0.25, 0.3);
  const glass = paint(0x0a101b, 0.7, 0.1);
  function mesh(geometry, material, x = 0, y = 0, z = 0) {
    const piece = new T.Mesh(geometry, material);
    piece.position.set(x, y, z);
    car.add(piece);
    return piece;
  }
  function block(x, y, z, length, height, width, material, angle = 0) {
    const part = mesh(
      new T.BoxGeometry(length, height, width),
      material,
      x,
      y,
      z,
    );
    part.rotation.z = angle;
    return part;
  }
  function pipe(points, radius, material) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    mesh(
      new T.TubeGeometry(
        path,
        Math.max(points.length * 5, 8),
        radius,
        8,
        false,
      ),
      material,
    );
  }
  // Each cross-section specifies its station, floor, roof and half-width.
  function shell(material, sections, offset = 0, power = 0.72) {
    const points = [],
      faces = [],
      sides = 32;
    const shape = (t) => Math.sign(t) * Math.pow(Math.abs(t), power);
    sections.forEach(([x, low, high, width], i) => {
      for (let j = 0; j < sides; j++) {
        const a = (2 * Math.PI * j) / sides;
        points.push(
          x,
          low + ((high - low) * (1 + shape(Math.cos(a)))) / 2,
          offset + width * shape(Math.sin(a)),
        );
        const u = i * sides + j,
          v = i * sides + ((j + 1) % sides);
        if (i) faces.push(u - sides, v - sides, u, u, v - sides, v);
      }
    });
    const end = (sections.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++)
      faces.push(0, i + 1, i, end, end + i, end + i + 1);
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    mesh(geo, material);
  }
  function disc(x, y, z, radius, depth, material) {
    const part = mesh(
      new T.CylinderGeometry(radius, radius, depth, 56),
      material,
      x,
      y,
      z,
    );
    part.rotation.x = Math.PI / 2;
  }
  function ring(x, y, z, radius, thickness, material) {
    mesh(new T.TorusGeometry(radius, thickness, 8, 72), material, x, y, z);
  }

  // Floor, nose, monocoque and tapered engine fairing.
  shell(
    carbon,
    [
      [-1.38, 0.06, 0.11, 0.17],
      [-1.05, 0.055, 0.12, 0.69],
      [-0.62, 0.052, 0.1, 0.79],
      [1.42, 0.055, 0.1, 0.76],
      [1.81, 0.06, 0.16, 0.48],
      [2.35, 0.11, 0.26, 0.48],
    ],
    0,
    0.24,
  );
  shell(red, [
    [-2.81, 0.11, 0.16, 0.09],
    [-2.74, 0.095, 0.21, 0.106],
    [-2.34, 0.14, 0.285, 0.118],
    [-1.72, 0.205, 0.44, 0.175],
    [-1.25, 0.125, 0.52, 0.24],
    [-0.65, 0.08, 0.56, 0.31],
    [-0.32, 0.085, 0.52, 0.36],
    [0.39, 0.08, 0.57, 0.36],
    [0.96, 0.09, 0.51, 0.27],
    [1.97, 0.14, 0.36, 0.14],
    [2.25, 0.16, 0.33, 0.12],
  ]);
  shell(red, [
    [0.21, 0.51, 0.74, 0.095],
    [0.29, 0.49, 0.97, 0.139],
    [0.44, 0.46, 1, 0.135],
    [0.68, 0.38, 0.91, 0.137],
    [1.32, 0.27, 0.68, 0.104],
    [2.08, 0.26, 0.41, 0.062],
  ]);
  shell(carbon, [
    [0.187, 0.76, 0.95, 0.098],
    [0.27, 0.73, 0.972, 0.115],
    [0.33, 0.76, 0.946, 0.09],
  ]);
  shell(carbon, [
    [-0.6, 0.49, 0.54, 0.105],
    [-0.39, 0.48, 0.555, 0.239],
    [0.025, 0.49, 0.58, 0.253],
    [0.32, 0.515, 0.64, 0.18],
  ]);
  shell(chalk, [
    [-0.142, 0.542, 0.7, 0.06],
    [-0.09, 0.51, 0.78, 0.117],
    [0.02, 0.5, 0.817, 0.141],
    [0.1, 0.53, 0.78, 0.121],
    [0.16, 0.55, 0.676, 0.077],
  ]);
  shell(glass, [
    [-0.156, 0.606, 0.688, 0.059],
    [-0.102, 0.599, 0.713, 0.132],
    [0.037, 0.617, 0.72, 0.144],
  ]);
  pipe(
    [
      [-0.56, 0.515, 0],
      [-0.55, 0.68, 0],
      [-0.49, 0.75, 0],
    ],
    0.024,
    carbon,
  );
  for (const side of [-1, 1]) {
    const z = (n) => side * n;
    shell(
      red,
      [
        [-0.54, 0.28, 0.465, 0.135],
        [-0.47, 0.232, 0.492, 0.22],
        [-0.26, 0.169, 0.523, 0.248],
        [0.02, 0.137, 0.51, 0.253],
        [0.58, 0.115, 0.375, 0.214],
        [0.99, 0.105, 0.257, 0.162],
        [1.36, 0.096, 0.167, 0.088],
      ],
      z(0.456),
    );
    shell(
      carbon,
      [
        [-0.554, 0.321, 0.451, 0.146],
        [-0.505, 0.293, 0.46, 0.184],
        [-0.44, 0.29, 0.45, 0.173],
      ],
      z(0.463),
      0.55,
    );
    pipe(
      [
        [-0.49, 0.75, 0],
        [-0.39, 0.756, z(0.19)],
        [-0.12, 0.727, z(0.266)],
        [0.085, 0.66, z(0.251)],
        [0.23, 0.54, z(0.198)],
      ],
      0.029,
      carbon,
    );
    pipe(
      [
        [-0.42, 0.5, z(0.25)],
        [-0.49, 0.587, z(0.425)],
      ],
      0.012,
      carbon,
    );
    block(-0.49, 0.585, z(0.485), 0.085, 0.061, 0.173, red);
    block(0.074, 0.108, z(0.754), 2.44, 0.04, 0.029, red);
    // Front wing cascades and endplates.
    for (let i = 0; i < 4; i++) {
      block(
        -2.751 + i * 0.116,
        0.082 + i * 0.041,
        z(0.523),
        0.158,
        0.029,
        0.936,
        i === 3 ? red : carbon,
        i * 0.093 + 0.1,
      );
    }
    shell(
      red,
      [
        [-2.856, 0.064, 0.123, 0.017],
        [-2.73, 0.063, 0.183, 0.018],
        [-2.48, 0.063, 0.268, 0.018],
        [-2.324, 0.068, 0.283, 0.016],
      ],
      z(0.985),
      0.32,
    );
    block(-2.593, 0.11, z(0.159), 0.15, 0.117, 0.031, carbon);
    // Rear wing endplates and swan-neck supports.
    shell(
      red,
      [
        [2.099, 0.655, 0.759, 0.017],
        [2.22, 0.437, 0.908, 0.021],
        [2.565, 0.396, 0.947, 0.02],
        [2.627, 0.409, 0.954, 0.02],
      ],
      z(0.51),
      0.27,
    );
    pipe(
      [
        [2.08, 0.3, z(0.115)],
        [2.17, 0.54, z(0.115)],
        [2.148, 0.791, z(0.115)],
        [2.353, 0.783, z(0.115)],
      ],
      0.024,
      carbon,
    );
    block(2.28, 0.327, z(0.281), 0.281, 0.034, 0.56, carbon, 0.18);
    for (const x of [-1.77, 1.807]) {
      const rear = x > 0,
        width = rear ? 0.407 : 0.33,
        center = 1 - width / 2;
      // Rounded shoulders on a slick tyre, wheel covers, hubs and sidewall rings.
      const section = [
        [0.213, -0.49],
        [0.308, -0.5],
        [0.345, -0.46],
        [0.362, -0.37],
        [0.364, 0],
        [0.362, 0.37],
        [0.345, 0.46],
        [0.308, 0.5],
        [0.213, 0.49],
        [0.213, -0.49],
      ];
      const tyre = mesh(
        new T.LatheGeometry(
          section.map(([r, t]) => new T.Vector2(r, t * width)),
          72,
        ),
        rubber,
        x,
        0.364,
        z(center),
      );
      tyre.rotation.x = Math.PI / 2;
      disc(x, 0.364, z(center), 0.218, width, carbon);
      ring(x, 0.364, z(1), 0.311, 0.007, red);
      ring(x, 0.364, z(1), 0.224, 0.006, alloy);
      disc(x, 0.364, z(1), 0.147, 0.012, carbon);
      disc(x, 0.364, z(1.01), 0.053, 0.026, alloy);
      disc(x, 0.364, z(1.025), 0.036, 0.012, carbon);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        block(
          x + 0.166 * Math.cos(a),
          0.364 + 0.166 * Math.sin(a),
          z(1.002),
          0.084,
          0.012,
          0.009,
          alloy,
          a + 0.2,
        );
      }
      for (const height of [0.19, 0.434]) {
        for (const delta of [-0.43, 0.44]) {
          pipe(
            [
              [x + delta, height, z(0.131)],
              [x, height * 0.89, z(center)],
            ],
            0.017,
            carbon,
          );
        }
      }
      pipe(
        [
          [x - 0.22, 0.49, z(0.103)],
          [x, 0.166, z(center)],
        ],
        0.021,
        alloy,
      );
    }
  }
  // Longitudinal pinstripes and rear rain light.
  for (const sign of [-1, 1]) {
    pipe(
      [
        [-2.69, 0.224, 0.054 * sign],
        [-2.34, 0.284, 0.066 * sign],
        [-1.73, 0.431, 0.085 * sign],
        [-1.26, 0.507, 0.105 * sign],
        [-0.75, 0.549, 0.11 * sign],
      ],
      0.007,
      chalk,
    );
    pipe(
      [
        [-0.45, 0.416, 0.67 * sign],
        [-0.27, 0.418, 0.695 * sign],
        [0.02, 0.385, 0.706 * sign],
        [0.57, 0.253, 0.67 * sign],
        [0.984, 0.169, 0.614 * sign],
      ],
      0.012,
      carbon,
    );
    block(2.008, 0.099, 0.454 * sign, 0.48, 0.082, 0.019, carbon, 0.2);
  }
  block(
    2.363,
    0.226,
    0,
    0.019,
    0.085,
    0.065,
    new T.MeshBasicMaterial({ color: 0xff192e }),
  );
  block(2.321, 0.727, 0, 0.43, 0.066, 1.036, carbon, 0.18);
  block(2.468, 0.865, 0, 0.3, 0.051, 1.03, red, 0.35);
  block(2.593, 0.93, 0, 0.068, 0.02, 1.029, carbon, 0.35);
  for (let i = -3; i <= 3; i++)
    block(2.066, 0.139, i * 0.14, 0.563, 0.145, 0.021, carbon, 0.16);
  return car;
}
