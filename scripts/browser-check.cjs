// Install playwright-core and axe-core on NODE_PATH. Run against scripts/start.sh.
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const origin = process.env.APEX_CHECK_URL || "http://127.0.0.1:8765";
  try {
    for (const width of [1440, 390, 820]) {
      const p = await browser.newPage({
        viewport: { width, height: 940 },
        reducedMotion: width === 390 ? "reduce" : "no-preference",
      });
      p.setDefaultTimeout(process.env.APEX_CHECK_URL ? 30000 : 7000);
      const errors = [],
        issues = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("requestfailed", (request) => {
        if (request.failure()?.errorText !== "net::ERR_ABORTED")
          console.error("Request failed", request.url(), request.failure());
      });
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url() + " " + r.status());
      });
      await p.goto(origin);
      await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
      async function wait(s) {
        try {
          await p.locator(s).first().waitFor();
        } catch (error) {
          console.error(
            p.url(),
            (await p.locator("main").innerText()).slice(0, 250),
            errors,
          );
          throw error;
        }
      }
      async function check(name, selector) {
        await wait(selector);
        await p.evaluate(async () => {
          await document.fonts.ready;
          const banner = document.querySelector(".hero");
          if (banner) {
            const image = new Image();
            image.src = "/assets/apex.webp";
            await image.decode();
          }
        });
        if (await p.locator("#screen").count()) {
          const bounds = await p.locator("#dust").boundingBox();
          assert.equal(bounds.x, 0, name + " shifted horizontally");
          assert.ok(Math.abs(bounds.y) < 1, name + " shifted vertically");
        }
        await p.screenshot({
          path: "/private/tmp/apex-" + name + "-" + width + ".png",
          fullPage: !(await p.locator("#sequence").count()),
          animations: "disabled",
        });
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
          name + " overflow",
        );
        const a = await p.evaluate(async () =>
          (
            await axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            })
          ).violations.map((v) => [
            v.id,
            v.nodes.slice(0, 2).map((n) => n.target),
          ]),
        );
        if (a.length) issues.push([name, a]);
        console.log(width, name, JSON.stringify(a));
      }
      async function go(k) {
        if (await p.locator("#menu").isVisible()) await p.click("#menu");
        await p.click('nav a[href="#' + k + '"]');
      }
      await check("home", ".frontMatter h1");
      console.log(
        "initial transfer bytes",
        await p.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .reduce(
              (n, x) =>
                n + (x.name.startsWith(location.origin) ? x.transferSize : 0),
              0,
            ),
        ),
      );
      assert.equal(await p.locator(".timeline button").count(), 6);
      assert.equal(
        await p.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .some((e) => e.name.includes("three.module")),
        ),
        false,
      );
      await p.click("#openIndex");
      await check("index", "#index[open]");
      assert.equal(await p.locator("#index a").count(), 7);
      await p.click('#index [data-seek="1"]');
      await wait(".chapter:not([inert]) #showCar");
      await p.click("#showCar");
      await check("car", "#stage canvas, #stage img");
      if (await p.locator("#stage canvas").count()) {
        await p.locator("#stage canvas").press("ArrowRight");
        await p.getByRole("button", { name: "Focus on cockpit" }).click();
        assert.equal(
          await p.getAttribute("#component a", "href"),
          "#telemetry",
        );
      }
      await p.click('[data-view="tyres"]');
      assert.equal(await p.getAttribute("#component a", "href"), "#strategy");
      await p.keyboard.press("Escape");
      for (const [i, selector] of [
        [2, "#sample input"],
        [3, "#raceSummary"],
        [4, "#pitPreview input"],
        [5, "#prediction input"],
      ]) {
        await p.click('.timeline [data-seek="' + i + '"]');
        await wait(".chapter:not([inert]) " + selector);
        await p.waitForFunction(
          (index) =>
            Math.abs(
              (window.scrollY /
                (document.documentElement.scrollHeight - innerHeight)) *
                5 -
                index,
            ) < 0.01,
          i,
        );
        await p.waitForFunction(
          (sel) =>
            getComputedStyle(document.querySelector(sel).closest(".chapter"))
              .opacity === "1",
          selector,
        );
        await check("scene" + i, selector);
        if (i === 2 || i === 4 || i === 5) {
          const input = p.locator(selector);
          const before = await input.getAttribute("aria-valuetext");
          await input.press("ArrowRight");
          assert.notEqual(await input.getAttribute("aria-valuetext"), before);
        }
        if (i === 4 && width === 1440) {
          assert.equal(await p.locator(".lapNumbers span").count(), 20);
          assert.equal(
            await p
              .locator(".pitRail")
              .evaluate(
                (el) =>
                  el.clientHeight === el.scrollHeight ||
                  getComputedStyle(el).overflow === "visible",
              ),
            true,
          );
        }
      }
      const strip = await p.locator(".timeline").boundingBox();
      const y = strip.y + strip.height / 2;
      await p.mouse.move(strip.x + (strip.width * 11) / 12, y);
      await p.mouse.down();
      await p.mouse.move(strip.x + (strip.width * 5) / 12, y, { steps: 5 });
      await p.mouse.up();
      await wait('.timeline [data-seek="2"][aria-current="step"]');
      await p.click("#enter");
      await check("mission", "#useLap");
      if (width === 390)
        assert.equal(
          await p
            .locator(".hero")
            .evaluate((e) => getComputedStyle(e, "::before").animationName),
          "none",
        );
      await p.click("#nextRace");
      await wait('h1:text("Qatar")');
      await p.click("#prevRace");
      await wait('h1:text("Las Vegas")');
      await p.selectOption("#compare", { index: 1 });
      const lap = await p.inputValue("#lap"),
        driver = await p.inputValue("#driver");
      await p.click(".actions a");
      await check("replay", "#lap");
      assert.equal(await p.inputValue("#lap"), lap);
      assert.equal(await p.inputValue("#driver"), driver);
      await p.selectOption("#speed", "4");
      await p.click("#play");
      await p.waitForFunction(
        (x) => document.querySelector("#lap").value !== x,
        lap,
      );
      await p.click("#play");
      await p.locator("#pacePlot svg").press("Home");
      assert.equal(await p.inputValue("#lap"), "1");
      await p.locator("#pacePlot svg").press("ArrowRight");
      assert.equal(await p.inputValue("#lap"), "2");
      await p.locator("#lap").fill(lap);
      await p.click("#useLap");
      await check("pace", "#send");
      assert.equal(+(await p.inputValue("[name=lap]")), +lap - 1);
      const original = (
        await (
          await p.request.get(
            origin +
              (process.env.APEX_CHECK_URL
                ? "/records/replay/11420.json"
                : "/api/replay/11420"),
          )
        ).json()
      ).find((x) => x.driver_number == driver && x.lap_number + 1 == lap);
      assert.equal(
        await p.locator("#result .big").innerText(),
        original.prediction.toFixed(3) + " s",
      );
      assert.ok(
        (await p.locator("#result").innerText()).includes(
          "Recorded target · " + original.target.toFixed(3),
        ),
      );
      await p.click("#send");
      await check("strategy", "#stop");
      await p.fill("[name=pit]", "34");
      await p.click("form button");
      await wait("#stop");
      await p.locator("#stop").fill("1");
      assert.match(await p.locator("#plan").innerText(), /Stop after lap 1/);
      await go("telemetry");
      await check("telemetry", "#plots svg");
      await p.selectOption("#zoom", "12");
      await p.selectOption("#channel", "rpm");
      await p.locator("#plots svg").first().press("ArrowRight");
      assert.ok(
        await p
          .locator("#plots svg")
          .evaluateAll((nodes) =>
            nodes.every((e) => e.getAttribute("aria-valuenow") === "5"),
          ),
      );
      await go("anomaly");
      await check("anomaly", "#detector");
      await p.selectOption("#detector", "reconstruction");
      await go("research");
      await check("research", "#distribution .hist");
      await p.click("#engineer");
      await p.click("[data-topic=strategy]");
      await check("engineer", "#brief article h3");
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("dialog").isVisible(), false);
      assert.deepEqual(errors, []);
      if (issues.length) process.exitCode = 1;
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
