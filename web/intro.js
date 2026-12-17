import { $ } from "./core.js";

const workspaces = [
  [
    "mission",
    "Mission Control",
    "Choose a Grand Prix and compare drivers, lap times and forecasts.",
  ],
  [
    "replay",
    "Race Replay",
    "Step through a race lap by lap and inspect pit stops and tyre stints.",
  ],
  [
    "telemetry",
    "Telemetry Studio",
    "Compare speed, braking, throttle, gears and RPM across two drivers.",
  ],
  [
    "pace",
    "Pace Forecast",
    "Use three completed laps to estimate the next lap and its likely range.",
  ],
  [
    "strategy",
    "Strategy Lab",
    "Test pit windows, tyre wear and the cost of staying out.",
  ],
  [
    "anomaly",
    "Anomaly Centre",
    "Find unusual telemetry and compare two detection methods.",
  ],
  [
    "research",
    "Research Lab",
    "Review the datasets, model tests and prediction errors.",
  ],
  [
    "engineer",
    "Race Engineer",
    "Ask about the data, model accuracy or your latest strategy.",
  ],
];

const scenes = [
  [
    "grand-prix",
    "Apex",
    "Intelligence",
    "Replay Formula 1 races, compare driver telemetry and predict lap times with machine learning.",
    "mission",
    "Enter Mission Control",
  ],
  [
    "replay",
    "Race",
    "Replay",
    "Revisit Las Vegas, Qatar and Abu Dhabi. Follow a driver through each lap and see where the gaps opened up.",
    "replay",
    "Open Race Replay",
  ],
  [
    "telemetry",
    "Telemetry",
    "Studio",
    "Follow two drivers through the same five minutes. Compare braking, throttle and speed on a shared timeline.",
    "telemetry",
    "Open Telemetry Studio",
  ],
];

const arrow =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
const cube =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 3 7v10l9 5 9-5V7zm0 20V12l9-5m-9 5L3 7"/></svg>';

function feature([key, name, copy]) {
  const engineer = key === "engineer";
  const tag = engineer ? "button" : "a";
  return `<${tag} class="feature" ${engineer ? 'id="ask" aria-haspopup="dialog"' : 'href="#' + key + '"'}>
    <span class="still"><img loading="lazy" width="880" height="436" alt="" src="/assets/${key}.webp"></span>
    <span class="featureTitle">${name}${arrow}</span>
    <span class="caption">${copy}</span>
  </${tag}>`;
}

export function render(main) {
  main.innerHTML = `
    <section class="cinema" aria-label="Featured workspaces" aria-roledescription="carousel">
      <div class="camera"></div>
      <div class="lead">
        <div class="eyebrow">Formula 1 analytics</div>
        <div class="story" aria-live="polite" aria-atomic="true"></div>
        <div class="launch">
          <a id="enter" class="primary"></a>
          <button id="showCar" aria-haspopup="dialog">${cube}Explore in 3D</button>
        </div>
      </div>
      <div class="reel">
        <button id="explore">${arrow} Explore workspaces</button>
        <div class="frames">
          <span id="frame"></span><span class="track"><i></i></span>03
          <button aria-label="Previous feature" id="previous">${arrow}</button>
          <button aria-label="Next feature" id="upcoming">${arrow}</button>
        </div>
      </div>
    </section>
    <section class="directory" aria-labelledby="directoryTitle">
      <h2 tabindex="-1" id="directoryTitle">Workspaces</h2>
      <div class="features">${workspaces.map(feature).join("")}</div>
    </section>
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
  let index = 0;
  const camera = $(".camera");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // A brief trail follows the entry shot, then leaves the scene still.
  function sparks() {
    const burst = document.createElement("span");
    burst.className = "sparks";
    burst.ariaHidden = "true";
    for (let i = 0; i < 26; i++) {
      const spark = document.createElement("i");
      spark.style.setProperty("--angle", -64 + ((i * 37) % 73) + "deg");
      spark.style.setProperty("--travel", 44 + ((i * 23) % 120) + "px");
      spark.style.animationDelay = 180 + ((i * 71) % 795) + "ms";
      burst.append(spark);
    }
    camera.append(burst);
  }
  function change(step) {
    index = (index + step + scenes.length) % scenes.length;
    const [image, first, second, text, route, label] = scenes[index];
    camera.innerHTML = `<img src="/assets/${image}.webp" fetchpriority="high" alt="">`;
    if (!index && !reduced.matches) sparks();
    $(".story").innerHTML = `<h1>${first}<br>${second}</h1><p>${text}</p>`;
    $("#enter").href = "#" + route;
    $("#enter").innerHTML = label + arrow;
    $("#frame").textContent = "0" + (index + 1);
    $(".track i").style.transform = "translateX(" + index * 100 + "%)";
    $(".cinema").dataset.scene = image;
  }
  change(0);
  $("#previous").onclick = () => change(-1);
  $("#upcoming").onclick = () => change(1);
  $("#ask").onclick = () => $("#engineer").click();
  $("#explore").onclick = () => {
    const title = $("#directoryTitle");
    title.focus({ preventScroll: true });
    title.scrollIntoView({ behavior: reduced.matches ? "instant" : "smooth" });
  };

  const garage = $("#garage");
  let viewer,
    opening = 0;
  const views = {
    front: [
      "grand-prix",
      "Start at the front wing. Follow the car through a race and compare each lap with another driver’s.",
      "replay",
      "Race Replay",
    ],
    cockpit: [
      "telemetry",
      "See what the driver does behind the wheel. Compare braking, throttle and gear changes over time.",
      "telemetry",
      "Telemetry Studio",
    ],
    tyres: [
      "strategy",
      "As tyres wear, lap times can rise. Change the wear rate and pit loss to see when a stop pays off.",
      "strategy",
      "Strategy Lab",
    ],
  };
  function select(move) {
    const buttons = garage.querySelectorAll("[data-view]");
    function visit(view) {
      const [, description, route, name] = views[view];
      for (const button of buttons)
        button.setAttribute("aria-pressed", button.dataset.view === view);
      $("#component").innerHTML =
        `<p>${description}</p><a class="primary" href="#${route}">${name} →</a>`;
      move(view);
    }
    for (const button of buttons) {
      button.disabled = false;
      button.onclick = () => visit(button.dataset.view);
    }
    visit("front");
    return visit;
  }
  function close() {
    opening++;
    for (const button of garage.querySelectorAll("[data-view]"))
      button.onclick = null;
    viewer?.();
    viewer = null;
  }
  garage.onclose = close;
  $("#exit").onclick = () => garage.close();
  $("#showCar").onclick = async () => {
    const id = ++opening;
    $("#stage").innerHTML = '<p role="status">Preparing the 3D model…</p>';
    $("#component").replaceChildren();
    for (const button of garage.querySelectorAll("[data-view]"))
      button.disabled = true;
    garage.showModal();
    try {
      const { show } = await import("./garage.js");
      if (id === opening && garage.open && garage.isConnected)
        viewer = show(garage, select);
    } catch {
      if (id === opening && garage.isConnected) {
        select((view) => {
          $("#stage").innerHTML =
            `<img src="/assets/${views[view][0]}.webp" alt=""><p>Photo tour · 3D requires WebGL 2</p>`;
        });
      }
    }
  };
  return () => {
    close();
    garage.close();
  };
}
