import { $, get, api, state as S, clock, signed, n } from "./core.js";
import { bindCar } from "./tour.js";
import { makeFilm } from "./film.js";

const chapters = [
  "The frozen millisecond",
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
        <h1>Anatomy <em>of</em> Speed</h1>
      </div>
      <section class="chapter" inert>
        <div class="subtitle">Driver perspective</div>
        <h2>Behind <br>the visor</h2>
        <p>Every lift, shift and touch of the brakes leaves a trace. Follow the signals from the cockpit to the pit wall.</p>
        <button id="showCar" class="filmLink" aria-haspopup="dialog">Explore the car in 3D ${arrow}</button>
      </section>
      <section class="chapter" inert>
        <div class="subtitle">Lusail · 08 Oct 2023 · Driver 1</div>
        <h2>Speed <br>trace</h2>
        <div id="sample" class="sample">Loading telemetry…</div>
        <div class="choices"><a id="inspectSignal" class="filmLink" href="#telemetry">Telemetry Studio ${arrow}</a><a href="#anomaly">Anomalies ${arrow}</a></div>
      </section>
      <section class="chapter" inert>
        <div class="subtitle">Race Replay · 2026</div>
        <h2 id="place">Lusail</h2>
        <div class="tracks">${Object.entries(races)
          .map(([key, name]) => `<button data-race="${key}">${name}</button>`)
          .join("")}</div>
        <p id="raceSummary">Choose a circuit to open a historical replay.</p>
        <a id="openRace" class="filmLink" href="#replay">Replay race ${arrow}</a>
      </section>
      <section class="chapter" inert>
        <div class="subtitle">Strategy Lab · simulation</div>
        <h2>Box or <br>stay out?</h2>
        <div id="pitPreview" class="sample">Calculating scenarios…</div>
        <a href="#strategy" id="planRace" class="filmLink">Compare strategies ${arrow}</a>
      </section>
      <section class="chapter" inert>
        <div class="subtitle">Pace Forecast · Historical test</div>
        <h2>The next lap</h2>
        <div id="prediction" class="sample">Loading lap history…</div>
        <div class="choices"><a class="filmLink" href="#pace" id="predict">Inspect forecast ${arrow}</a><a href="#research">Research Lab ${arrow}</a></div>
        <button id="ask" class="ask">Ask Race Engineer ${arrow}</button>
      </section>
      <div class="filmBar">
        <div id="chapterName"><b>01</b><i></i><span>The frozen millisecond</span></div>
        <button id="advance"><span class="down">↓</span><span>Scroll to explore</span></button>
        <button id="audio" aria-pressed="false"><span class="wave" aria-hidden="true">${"<i></i>".repeat(7)}</span><span>Sound off</span></button>
      </div>
      <div class="timeline" aria-label="Story chapters" role="group">${chapters.map((label, i) => `<button aria-label="Go to ${label}" data-seek="${i}"><i></i></button>`).join("")}</div>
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
  </dialog>
    <dialog id="garage" aria-labelledby="carTitle">
      <div class="row"><h2 id="carTitle">Explore the car</h2><button id="exit" aria-label="Close 3D viewer">✕</button></div>
      <div id="stage"><p role="status">Preparing the 3D model…</p></div>
      <div class="views" aria-label="Car views" role="group">
        <button data-view="front">Front wing</button>
        <button data-view="cockpit">Cockpit</button>
        <button data-view="tyres">Rear tyres</button>
      </div>
      <div id="component" aria-live="polite"></div>
    </dialog>`;
  const unbind = bindCar();
  const sections = [...main.querySelectorAll(".frontMatter,.chapter")];
  const seek = [...main.querySelectorAll(".timeline button")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const sequence = $("#sequence");
  const screen = $("#screen");
  const index = $("#index");
  const controller = new AbortController();
  const { signal } = controller;
  const film = makeFilm(screen);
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
    if (!loading && target > 0.03) preload();
    if (target > 1.85 && !$("#pit").src) {
      $("#pit").src = "/assets/pitwall.webp";
      $("#finish").src = "/assets/finish.webp";
      loadScenarios();
    }
    const chapter = Math.round(position);
    if (chapter !== current) {
      current = chapter;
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
      const offset = i - position;
      section.style.visibility = Math.abs(offset) > 0.5 ? "hidden" : "visible";
      section.style.opacity = Math.min(
        1,
        Math.max(0, (0.5 - Math.abs(offset)) * 5),
      );
      section.style.transform = `translate3d(0,${offset * (i ? 14 : 33)}vh,0) scale(${i ? 1 : 1 + position * 0.42})`;
      seek[i].style.setProperty(
        "--progress",
        Math.min(1, Math.max(0, position - i + 1)),
      );
    });
    film.paint(position, reduced.matches);
    if (audio) audio.move(position, Math.abs(diff));
    if (!reduced.matches && position !== target) schedule();
  }
  function scroll() {
    const travel = Math.max(1, sequence.offsetHeight - screen.offsetHeight);
    target = Math.max(0, Math.min(last, (scrollY * last) / travel));
    schedule();
  }
  function jump(i) {
    index.close();
    const top = (i * (sequence.offsetHeight - screen.offsetHeight)) / last;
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
  $("#advance").onclick = () => jump((current + 1) % chapters.length);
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
        '<output></output><input type="range" min="0" max="59" aria-label="Telemetry window"><small>Five-second averages · drag to inspect</small>';
      const slider = el.querySelector("input");
      slider.value = sampleIndex;
      slider.oninput = () => {
        sampleIndex = +slider.value;
        const row = rows[sampleIndex];
        el.querySelector("output").textContent =
          `${n(row.speed, 1)} km/h · ${n(row.throttle, 0)}% throttle`;
        slider.setAttribute(
          "aria-valuetext",
          `${5 * sampleIndex} to ${5 * sampleIndex + 5} seconds, ${el.querySelector("output").textContent}`,
        );
        film.cursor(sampleIndex);
        schedule();
      };
      slider.oninput();
      function inspect(e) {
        if (current !== 2 || e.target !== screen) return;
        const sample = film.hit(
          e.clientX,
          e.clientY - screen.getBoundingClientRect().top,
        );
        if (sample !== null && sample !== sampleIndex) {
          slider.value = sample;
          slider.oninput();
        }
      }
      screen.addEventListener("pointerdown", inspect, { signal });
      screen.addEventListener(
        "pointermove",
        (e) => {
          if (e.buttons === 1) inspect(e);
        },
        { signal },
      );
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
        '<output></output><input aria-label="Stop after lap" type="range" min="1" max="19" value="7"><small>20 laps · 17 s pit loss · 0.12 s wear per lap</small>';
      const slider = el.querySelector("input");
      slider.oninput = () => {
        el.querySelector("output").textContent =
          `Lap ${slider.value} · ${signed(result.rows[+slider.value].delta)} s vs staying out`;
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
        '<output></output><input type="range" min="0" value="0" aria-label="Scored lap"><small></small>';
      const slider = el.querySelector("input");
      if (!laps.length) throw Error("No scored laps");
      slider.max = laps.length - 1;
      slider.oninput = () => {
        recorded = laps[+slider.value];
        el.querySelector("output").textContent =
          `${clock(recorded.prediction)} forecast`;
        el.querySelector("small").textContent =
          `Las Vegas · Driver 1 · Lap ${recorded.lap_number + 1} · ${clock(recorded.target)} observed`;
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
  const idle = setTimeout(preloadIfNeeded, 2200);
  function preloadIfNeeded() {
    if (!loading) preload();
  }
  return () => {
    controller.abort();
    clearTimeout(idle);
    cancelAnimationFrame(frame);
    audio?.close();
    unbind();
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
