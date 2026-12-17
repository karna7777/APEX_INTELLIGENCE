import { $ } from "./core.js";
export function bindCar() {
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
