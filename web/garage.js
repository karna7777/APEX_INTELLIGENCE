import * as T from "./assets/three.module.min.js";
import { buildCar } from "./car.js";

function studio() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#222936";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = "white";
  for (const [x, y, w, h] of [
    [0, 94, 1024, 64],
    [38, 198, 230, 20],
    [376, 198, 220, 25],
    [732, 195, 233, 47],
  ])
    ctx.fillRect(x, y, w, h);
  const env = new T.CanvasTexture(canvas);
  env.mapping = T.EquirectangularReflectionMapping;
  env.colorSpace = T.SRGBColorSpace;
  return env;
}

export function show(garage, select) {
  const stage = garage.querySelector("#stage");
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  const car = buildCar();
  scene.add(car);
  scene.environment = studio();
  scene.environmentIntensity = 1.35;
  scene.add(new T.HemisphereLight(0xf8faff, 0x635862, 1.15));
  function light(color, strength, x, y, z) {
    const sun = new T.DirectionalLight(color, strength);
    sun.position.set(x, y, z);
    scene.add(sun);
  }
  light(0xffeee6, 2.1, -4, 6, 2);
  light(0xb7d7ff, 3, 2, 3, -4);
  const shade = new T.Mesh(
    new T.PlaneGeometry(8, 4),
    new T.ShaderMaterial({
      transparent: true,
      vertexShader:
        "varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v; void main(){float d=length((v-.5)*2.); gl_FragColor=vec4(.01,.015,.02,.9*(1.-smoothstep(.29,1.,d)));}",
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  scene.add(shade);
  const camera = new T.PerspectiveCamera(29, 1, 0.05, 55);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const presets = {
    front: [-0.78, 0.345, 1],
    cockpit: [-0.13, 1.19, 1.18],
    tyres: [0.83, 0.345, 1.02],
  };
  let current = [-1.18, 0.56, 0.88],
    target = presets.front.slice(),
    frame = 0,
    disposed = false;
  function draw() {
    frame = 0;
    let moving = false;
    current = current.map((x, i) => {
      const distance = target[i] - x;
      if (reduced.matches || Math.abs(distance) < 0.0008) return target[i];
      moving = true;
      return x + distance * 0.145;
    });
    const [yaw, pitch, zoom] = current;
    // Fit the car at every rotation, including portrait screens and overhead views.
    const footprint = 2.85 * Math.abs(Math.sin(yaw)) + Math.abs(Math.cos(yaw));
    const vertical = footprint * Math.sin(pitch) + 0.52 * Math.cos(pitch);
    const horizontal = 2.85 * Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw));
    const radius = Math.max(
      8.65 / zoom,
      vertical * 4.55 + footprint * Math.cos(pitch),
      (horizontal * 4.28) / camera.aspect + footprint * Math.cos(pitch),
    );
    camera.position.set(
      radius * Math.sin(yaw) * Math.cos(pitch),
      0.39 + radius * Math.sin(pitch),
      radius * Math.cos(yaw) * Math.cos(pitch),
    );
    camera.lookAt(0, 0.39, 0);
    renderer.render(scene, camera);
    for (const point of markers) {
      const { x, y } = point.anchor.clone().project(camera);
      point.button.style.left = (x + 1) * 50 + "%";
      point.button.style.top = (1 - y) * 50 + "%";
    }
    if (moving) request();
  }
  function request() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  const size = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = stage;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    request();
  });
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Illustrative 3D race car. Drag or use the arrow keys to rotate.",
  );
  const tip = document.createElement("p");
  tip.textContent = "Illustrative model · Drag or use arrow keys to rotate";
  stage.replaceChildren(canvas, tip);
  size.observe(stage);
  let drag;
  function rotate(dx, dy) {
    target[0] -= dx;
    target[1] = T.MathUtils.clamp(target[1] + dy, 0.06, 1.5);
    request();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY];
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onpointermove = (e) => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    rotate((e.clientX - drag[0]) * 0.009, (e.clientY - drag[1]) * 0.009);
    drag = [e.clientX, e.clientY];
  };
  canvas.onkeydown = (e) => {
    const delta = {
      ArrowRight: [0.19, 0],
      ArrowLeft: [-0.19, 0],
      ArrowDown: [0, -0.14],
      ArrowUp: [0, 0.14],
    }[e.key];
    if (delta) {
      e.preventDefault();
      rotate(...delta);
    }
  };
  const markers = [];
  const visit = select((view) => {
    for (const marker of markers)
      marker.button.classList.toggle("selected", marker.view === view);
    target = presets[view].slice();
    current[0] -=
      Math.round((current[0] - target[0]) / (2 * Math.PI)) * 2 * Math.PI;
    request();
  });
  for (const [view, x, y, z] of [
    ["front", -2.65, 0.2, 0],
    ["cockpit", 0, 0.82, 0],
    ["tyres", 1.8, 0.69, 0.85],
  ]) {
    const button = document.createElement("button");
    button.className = "marker";
    button.setAttribute(
      "aria-label",
      "Focus on " +
        garage
          .querySelector('[data-view="' + view + '"]')
          .textContent.toLowerCase(),
    );
    button.title = garage.querySelector(
      '[data-view="' + view + '"]',
    ).textContent;
    if (view === "front") button.classList.add("selected");
    button.onclick = () => visit(view);
    stage.append(button);
    markers.push({ view, button, anchor: new T.Vector3(x, y, z) });
  }
  return () => {
    disposed = true;
    size.disconnect();
    cancelAnimationFrame(frame);
    scene.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.dispose();
    });
    scene.environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    stage.replaceChildren();
  };
}
