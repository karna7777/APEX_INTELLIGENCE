import { $, get, api, state as S, clock, signed, n } from "./core.js";
import { makeFilm } from "./film.js";

const chapters = [
  "The frozen millisecond",
  "Through the corner",
  "Inside the cockpit",
  "Driver telemetry",
  "Circuit archive",
  "Pit strategy",
  "Predicting pace",
];
const races = { 11420: "Las Vegas", 11428: "Lusail", 11436: "Yas Marina" };
const arrow = '<span aria-hidden="true">↗</span>';
const number = (i) => String(i + 1).padStart(2, "0");

export function render(main) {
  main.innerHTML = `
  <div id="sequence">
    <div id="screen">
      <div id="cameraRig" aria-hidden="true">
        <picture>
          <source media="(max-aspect-ratio: 3/4)" srcset="/assets/frozen-mobile.webp">
          <img id="frozen" src="/assets/frozen.webp" alt="" fetchpriority="high">
        </picture>
        <img id="visor" alt="">
        <img id="pit" alt="">
        <img id="finish" alt="">
      </div>
      <canvas id="dust" aria-hidden="true"></canvas>
      <div class="frontMatter">
        <div class="byline">A motorsport study</div>
        <h1><span>Anatomy</span> <em>of</em> <span>Speed</span></h1>
      </div>
      <section class="chapter slide" inert>
        <div class="subtitle">Corner study</div>
        <h2>Catch<br> <em>the slide</em></h2>
        <p>The rear steps out. A touch of opposite steering brings the car back in line.</p>
      </section>
      <section class="chapter cockpit" inert>
        <div class="subtitle">Driver perspective</div>
        <h2>Behind<br> <em>the visor</em></h2>
        <p>A lift, a shift, a brush of the brakes. In the cockpit it’s instinct. At the pit wall it’s a signal.</p>
        <button id="toSignals" class="filmLink" data-seek="3">Follow the telemetry <span aria-hidden="true">↓</span></button>
      </section>
      <section class="chapter signals" inert>
        <h2>Speed <em>trace</em></h2>
        <div class="subtitle">Lusail · 08 Oct 2023 · Driver 1</div>
        <div id="sample" class="sample">Loading telemetry…</div>
        <div class="choices"><a id="inspectSignal" class="filmLink" href="#telemetry">Telemetry Studio ${arrow}</a><a class="filmLink" href="#anomaly">Anomalies ${arrow}</a></div>
      </section>
      <section class="chapter atlas" inert>
        <div class="subtitle">Circuit archive &nbsp;/&nbsp; 2026</div>
        <h2 id="place">Lusail</h2>
        <div class="tracks">${Object.entries(races)
          .map(
            ([key, name], i) =>
              `<button data-race="${key}"><small>${number(i)}</small>${name}<i aria-hidden="true">→</i></button>`,
          )
          .join("")}</div>
        <p id="raceSummary">Choose a circuit to open a historical replay.</p>
        <a id="openRace" class="filmLink" href="#replay">Replay race ${arrow}</a>
      </section>
      <section class="chapter pitlane" inert>
        <div class="subtitle">Strategy Lab &nbsp;/&nbsp; Simulation</div>
        <h2>Box <em>or</em><br> stay out?</h2>
        <div id="pitPreview" class="sample">Calculating scenarios…</div>
        <a href="#strategy" id="planRace" class="filmLink">Compare strategies ${arrow}</a>
      </section>
      <section class="chapter finale" inert>
        <div class="subtitle">Pace forecast &nbsp;/&nbsp; Historical test</div>
        <h2>The <em>next</em> lap</h2>
        <div id="prediction" class="sample">Loading lap history…</div>
        <div class="choices"><a class="filmLink" href="#pace" id="predict">Inspect forecast ${arrow}</a><a class="filmLink" href="#research">Research Lab ${arrow}</a></div>
        <button id="ask" class="filmLink ask">Ask Race Engineer ${arrow}</button>
      </section>
      <div class="filmBar">
        <div id="chapterName"><b>01</b><i></i><span>The frozen millisecond</span></div>
        <button id="advance"><span class="down">↓</span><span>Scroll to explore</span></button>
        <button id="audio" aria-pressed="false"><span class="wave" aria-hidden="true">${"<i></i>".repeat(7)}</span><span>Sound off</span></button>
      </div>
      <div class="timeline" aria-label="Story chapters" role="group">${chapters.map((label, i) => `<button aria-label="Go to ${label}" data-seek="${i}"><span aria-hidden="true">${number(i)} / ${label}</span><i></i></button>`).join("")}</div>
    </div>
  </div>
  <dialog id="index" aria-label="Experience and workspaces">
    <div class="row"><div class="subtitle">Apex Intelligence</div><button id="closeIndex" aria-label="Close menu">✕</button></div>
    <div class="contents">
      <div><h2>Experience</h2>${chapters.map((label, i) => `<button data-seek="${i}"><small>${number(i)}</small>${label}</button>`).join("")}</div>
      <div><h2>Workspaces</h2>${Array.from(document.querySelectorAll("#nav a"))
        .slice(1)
        .map((a) => `<a href="${a.hash}">${a.textContent}${arrow}</a>`)
        .join("")}<button id="askMenu">Race Engineer ${arrow}</button></div>
    </div>
  </dialog>`;
  const sections = [...main.querySelectorAll(".frontMatter,.chapter")];
  const seek = [...main.querySelectorAll(".timeline button")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sequence = $("#sequence");
  const screen = $("#screen");
  const index = $("#index");
  const controller = new AbortController();
  const { signal } = controller;
  const film = makeFilm(screen, schedule);
  let frame = 0,
    current = -1,
    position = 0,
    target = 0,
    audio,
    loading = false;
  let race = "11428",
    sampleIndex = 7,
    strategy,
    recorded;
  const scenario = {
    pace: 90,
    laps: 20,
    wear: 0.12,
    gain: 0.6,
    pit: 17,
    noise: 1,
  };
  const last = chapters.length - 1;
  function schedule() {
    if (!frame && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  let previousTime = 0;
  function draw(now = performance.now()) {
    frame = 0;
    const diff = target - position;
    const elapsed = Math.min(100, now - previousTime);
    previousTime = now;
    if (reduced.matches) position = Math.round(target);
    else if (Math.abs(diff) < 0.002) position = target;
    else position += diff * (1 - Math.exp(-elapsed / 69));
    if (!loading && target > 0) preload();
    if (target > 2.85 && !$("#pit").src) {
      $("#pit").src = "/assets/pitwall.webp";
      $("#finish").src = "/assets/finish.webp";
      loadScenarios();
    }
    // Hold the reading position through the centre of each shot.
    const chapter = Math.round(position);
    const distance = position - chapter;
    const cue = reduced.matches
      ? chapter
      : chapter +
        (Math.sign(distance) * Math.max(0, Math.abs(distance) - 0.11)) / 0.78;
    if (chapter !== current) {
      current = chapter;
      screen.removeAttribute("data-chart-hit");
      $("#chapterName b").textContent = number(current);
      $("#chapterName span").textContent = chapters[current];
      $("#advance span:last-child").textContent =
        current === last
          ? "Back to start"
          : current
            ? "Next chapter"
            : "Scroll to explore";
      $("#advance .down").textContent = current === last ? "↑" : "↓";
      sections.forEach((section, i) => {
        section.inert = i !== current;
        seek[i].setAttribute("aria-current", i === current ? "step" : "false");
      });
    }
    sections.forEach((section, i) => {
      let offset = i - cue;
      // Give the shot room to take over before the driver's caption arrives.
      if (i === 0) offset = -position * 2.48;
      if (i === 1) offset = (1 - position) * 1.4;
      if (i === 2 && position < 2) offset = (2 - position) * 1.72;
      section.style.visibility = Math.abs(offset) > 0.5 ? "hidden" : "visible";
      section.style.opacity = Math.min(
        1,
        Math.max(0, (0.5 - Math.abs(offset)) * 5),
      );
      if (Math.abs(offset) <= 0.5) {
        const d = offset * 2;
        const moves = [
          `translateY(${d * 5}vh) scale(${1 - d * 0.16})`,
          `translate3d(${d * -7}vw,${d * 4}vh,0)`,
          `translateX(${d * 9}vw) rotateY(${-d * 15}deg)`,
          `translateY(${d * 6}vh)`,
          `translateX(${-d * 8}vw)`,
          `translateY(${d * 8}vh) rotate(${-d * 4}deg)`,
          `translateX(${d * 10}vw) scale(${1 - d * 0.18})`,
        ];
        section.style.transform = moves[i];
        section.style.setProperty("--shift", d);
      }
      seek[i].style.setProperty(
        "--progress",
        Math.min(1, Math.max(0, position - i + 1)),
      );
    });
    if (
      film.paint(
        cue,
        reduced.matches,
        position,
        position !== target || glide !== 0,
      )
    )
      schedule();
    if (audio) audio.move(position, Math.abs(diff));
    if (!reduced.matches && position !== target) schedule();
  }
  function scroll() {
    const travel = Math.max(1, sequence.offsetHeight - screen.offsetHeight);
    target = Math.max(0, Math.min(last, (scrollY * last) / travel));
    schedule();
  }
  let glide = 0;
  function stopGlide() {
    if (glide) {
      cancelAnimationFrame(glide);
      glide = 0;
      schedule();
    }
  }
  for (const event of [
    "wheel",
    "pointerdown",
    "touchstart",
    "keydown",
    "resize",
  ])
    window.addEventListener(event, stopGlide, { signal, passive: true });
  reduced.addEventListener("change", stopGlide, { signal });
  function jump(i, play = false) {
    stopGlide();
    index.close();
    const top = (i * (sequence.offsetHeight - screen.offsetHeight)) / last;
    // Play the camera pass only on explicit advance. Wheel and touch always
    // use the native scroll offset and can take over immediately.
    if (play && !reduced.matches && i > 0 && i <= 2 && position < i) {
      const from = scrollY;
      let elapsed = 0,
        previous = performance.now();
      const duration = Math.max(360, (i - position) * 1570);
      const step = (now) => {
        // Never jump across the corner when a device misses a frame.
        elapsed += Math.min(90, Math.max(0, now - previous));
        previous = now;
        const t = Math.min(1, elapsed / duration);
        window.scrollTo({
          top: from + (top - from) * t * t * (3 - 2 * t),
          behavior: "instant",
        });
        if (t < 1) glide = requestAnimationFrame(step);
        else {
          glide = 0;
          schedule();
        }
      };
      glide = requestAnimationFrame(step);
      return;
    }
    window.scrollTo({
      top,
      behavior:
        reduced.matches || Math.abs(position - i) > 1.2 ? "instant" : "smooth",
    });
    if (reduced.matches || Math.abs(position - i) > 1.2) position = i;
    scroll();
  }
  document.querySelector(".brand").onclick = () => jump(0);
  for (const b of main.querySelectorAll("[data-seek]"))
    b.onclick = () => jump(+b.dataset.seek);
  // A tap seeks a chapter. Dragging the same strip shuttles through the film.
  const rail = $(".timeline");
  let drag;
  rail.onpointerdown = (e) => {
    const button = e.target.closest("button");
    if (!e.isPrimary || e.button !== 0 || !button) return;
    button.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: e.clientX, moved: false };
  };
  rail.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return;
    const delta = e.clientX - drag.start;
    if (!drag.moved && Math.abs(delta) < 5) return;
    drag.moved = true;
    rail.classList.add("scrubbing");
    const bounds = rail.getBoundingClientRect();
    const fraction = (e.clientX - bounds.left) / bounds.width;
    const frame = Math.max(0, Math.min(last, fraction * chapters.length - 0.5));
    window.scrollTo({
      top: (frame * (sequence.offsetHeight - screen.offsetHeight)) / last,
      behavior: "instant",
    });
    scroll();
  };
  rail.onlostpointercapture = (e) => {
    if (e.pointerId !== drag?.id) return;
    if (drag.moved) {
      rail.classList.remove("scrubbing");
      jump(Math.round(target));
      // Suppress only the click synthesized at the end of this gesture.
      const block = (event) => {
        if (event.detail) event.stopPropagation();
      };
      rail.addEventListener("click", block, true);
      setTimeout(() => rail.removeEventListener("click", block, true), 0);
    }
    drag = null;
  };
  $("#advance").onclick = () => jump((current + 1) % chapters.length, true);
  $("#openIndex").onclick = () => index.showModal();
  $("#closeIndex").onclick = () => index.close();
  $("#askMenu").onclick = $("#ask").onclick = () => {
    index.close();
    $("#engineer").click();
  };
  $("#audio").onclick = async () => {
    const b = $("#audio");
    if (audio) {
      audio.close();
      audio = null;
    } else {
      try {
        audio = soundtrack();
        await audio.context.resume();
      } catch {
        b.lastElementChild.textContent = "Sound unavailable";
        b.disabled = true;
        return;
      }
    }
    b.setAttribute("aria-pressed", !!audio);
    b.lastElementChild.textContent = audio ? "Sound on" : "Sound off";
    schedule();
  };
  window.addEventListener("scroll", scroll, { signal, passive: true });
  window.addEventListener(
    "resize",
    () => {
      film.resize();
      scroll();
    },
    { signal },
  );
  reduced.addEventListener("change", scroll, { signal });
  screen.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "mouse" && !reduced.matches) {
        film.point(
          e.clientX / innerWidth - 0.5,
          e.clientY / screen.clientHeight - 0.5,
        );
        schedule();
      }
    },
    { signal },
  );
  for (const image of screen.querySelectorAll("img")) {
    image.addEventListener("load", schedule, { signal });
    image.addEventListener(
      "error",
      () => {
        setTimeout(() => {
          if (!signal.aborted) image.src = image.currentSrc || image.src;
        }, 500);
      },
      { signal, once: true },
    );
  }
  function choose(key) {
    race = key;
    $("#place").textContent = races[key];
    for (const b of document.querySelectorAll("[data-race]"))
      b.setAttribute("aria-pressed", b.dataset.race === race);
    const row = S.report?.by_race[key];
    if (row)
      $("#raceSummary").textContent =
        `${row.n} scored laps · ${n(row.mae_seconds)} s mean absolute forecast error.`;
    film.track(key);
    schedule();
  }
  for (const b of main.querySelectorAll("[data-race]"))
    b.onclick = () => choose(b.dataset.race);
  $("#openRace").onclick = () => {
    if (S.race !== race)
      Object.assign(S, {
        race,
        lap: null,
        driver: null,
        current: null,
        compare: "",
      });
  };
  function selectWindow() {
    Object.assign(S.tele, {
      key: 9221,
      x: sampleIndex,
      first: "speed",
      driver: "1",
      zoom: 60,
    });
  }
  $("#inspectSignal").onclick = selectWindow;
  $(".chapter a[href='#anomaly']").onclick = selectWindow;
  $("#planRace").onclick = () => {
    if (strategy) {
      S.scenario = { ...scenario };
      S.pendingPace = null;
      S.previewStop = +$("#pitPreview input").value;
    }
  };
  $("#predict").onclick = () => {
    if (!recorded) return;
    S.origin = { ...recorded, name: "Driver " + recorded.driver_number };
    S.history = {
      lap: recorded.lap_number,
      a: recorded.lag3,
      b: recorded.lag2,
      c: recorded.last_lap,
    };
  };
  function preview(selector, request, render) {
    request
      .then((data) => {
        if (!signal.aborted) render($(selector), data);
      })
      .catch(() => {
        if (!signal.aborted)
          $(selector).textContent =
            "Preview unavailable. Open the workspace to retry.";
      });
  }
  function fill(slider) {
    const progress =
      (slider.valueAsNumber - Number(slider.min)) /
      Math.max(1, slider.max - slider.min);
    slider.style.setProperty("--fill", 100 * progress + "%");
  }
  function preload() {
    loading = true;
    $("#visor").src = "/assets/visor.webp";

    preview("#sample", get("telemetry"), (el, data) => {
      const rows = data.rows
        .filter((r) => r.session === 9221 && r.driver === 1)
        .sort((a, b) => a.window - b.window);
      if (
        rows.length !== 60 ||
        rows.some((r, i) => r.window !== i || !Number.isFinite(r.speed))
      )
        throw Error();
      film.samples(rows);
      el.innerHTML =
        '<output><b></b> km/h <span></span></output><input type="range" min="0" max="59" aria-label="Telemetry window"><small>Five-second means · Drag to inspect</small>';
      const slider = el.querySelector("input");
      slider.value = sampleIndex;
      slider.oninput = () => {
        sampleIndex = +slider.value;
        const row = rows[sampleIndex];
        fill(slider);
        el.querySelector("b").textContent = n(row.speed, 1);
        el.querySelector("output span").textContent =
          n(row.throttle, 0) + "% throttle";
        slider.setAttribute(
          "aria-valuetext",
          `${5 * sampleIndex} to ${5 * sampleIndex + 5} seconds, ${el.querySelector("output").textContent}`,
        );
        film.cursor(sampleIndex);
        schedule();
      };
      slider.oninput();
      function inspect(e) {
        const overGraph = current === 3 && e.target === screen;
        if (!overGraph) {
          screen.removeAttribute("data-chart-hit");
          return;
        }
        const sample = film.hit(
          e.clientX,
          e.clientY - screen.getBoundingClientRect().top,
        );
        screen.toggleAttribute("data-chart-hit", sample !== null);
        if (e.buttons === 1 && sample !== null && sample !== sampleIndex) {
          slider.value = sample;
          slider.oninput();
        }
      }
      screen.addEventListener("pointerdown", inspect, { signal });
      screen.addEventListener("pointermove", inspect, { signal });
    });
    preview("#raceSummary", get("research"), (_, report) => {
      S.report = report;
      choose(race);
    });
    choose(race);
  }
  function loadScenarios() {
    preview("#pitPreview", api("strategy", scenario), (el, result) => {
      strategy = result;
      el.innerHTML =
        '<output></output><div class="pitRail"><div class="lapNumbers" aria-hidden="true"></div><input aria-label="Stop after lap" type="range" min="1" max="19" value="7"></div><small>20 laps · 17 s pit loss · 0.12 s wear per lap</small><div class="risk"></div>';
      el.querySelector(".lapNumbers").innerHTML = Array.from(
        { length: scenario.laps },
        (_, i) => `<span>${number(i)}</span>`,
      ).join("");
      const slider = el.querySelector("input");
      slider.oninput = () => {
        const row = result.rows[+slider.value];
        el.querySelector(".pitRail").style.setProperty(
          "--stop",
          5 * slider.value + "%",
        );
        el.querySelector("output").innerHTML =
          `<span>Pit after lap <strong>${slider.value}</strong></span> <b>${signed(row.delta)} s <small>vs staying out</small></b>`;
        el.querySelector(".risk").textContent =
          `Faster than staying out in ${n(row.faster * 100, 1)}% of simulations`;
        slider.setAttribute(
          "aria-valuetext",
          el.querySelector("output").textContent,
        );
      };
      slider.oninput();
    });
    preview("#prediction", get("replay/11420"), (el, rows) => {
      const laps = rows.filter((x) => x.driver_number === 1);
      el.innerHTML =
        '<output></output><input type="range" min="0" value="0" aria-label="Scored lap"><small></small><div class="errorReadout"></div>';
      const slider = el.querySelector("input");
      if (!laps.length) throw Error("No scored laps");
      slider.max = laps.length - 1;
      slider.oninput = () => {
        recorded = laps[+slider.value];
        fill(slider);
        el.querySelector("output").innerHTML =
          `<b>${clock(recorded.prediction)} <span>Forecast</span></b> <b>${clock(recorded.target)} <span>Observed</span></b>`;
        el.querySelector("small").textContent =
          `Las Vegas · Driver 1 · Lap ${recorded.lap_number + 1}`;
        el.querySelector(".errorReadout").textContent =
          `Forecast − observed  ${signed(recorded.prediction - recorded.target)} s`;
        slider.setAttribute(
          "aria-valuetext",
          el.querySelector("small").textContent +
            ", " +
            el.querySelector("output").textContent,
        );
      };
      slider.oninput();
    });
  }
  scroll();
  const warm = setTimeout(film.warm, 420);
  return () => {
    clearTimeout(warm);
    stopGlide();
    controller.abort();

    cancelAnimationFrame(frame);
    audio?.close();
    film.dispose();

    index.close();
    document.querySelector(".brand").onclick = null;
    $("#openIndex").onclick = null;
  };
}

// A user-enabled, scroll-responsive chord and filtered wind.
function soundtrack() {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const tones = [49, 73.42, 98.12, 146.84].map((freq, i) => {
    const tone = context.createOscillator(),
      gain = context.createGain();
    tone.frequency.value = freq;
    gain.gain.value = 0.055 / (1 + i);
    tone.connect(gain).connect(master);
    tone.start();
    return tone;
  });
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 3,
    context.sampleRate,
  );
  const noise = buffer.getChannelData(0);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
  const wind = context.createBufferSource(),
    filter = context.createBiquadFilter();
  wind.buffer = buffer;
  wind.loop = true;
  wind.connect(filter).connect(master);
  wind.start();
  return {
    context,
    move(p, velocity) {
      const t = context.currentTime;
      master.gain.setTargetAtTime(0.35, t, 0.2);
      filter.frequency.setTargetAtTime(
        145 + Math.min(velocity, 1) * 720,
        t,
        0.12,
      );
      tones.forEach((tone, i) =>
        tone.detune.setTargetAtTime(p * 36 + i * velocity * 25, t, 0.14),
      );
    },
    close() {
      context.close();
    },
  };
}
