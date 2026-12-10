// Run with playwright-core on NODE_PATH and Chrome installed.
const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("http://127.0.0.1:8765");
      await page.locator("figure").waitFor();
      async function go(i, selector) {
        await page.locator("nav button").nth(i).click();
        await page.locator(selector).first().waitFor({ timeout: 12000 });
        if (
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        )
          throw Error("Overflow " + i);
      }
      await page.selectOption("#number", { index: 1 });
      const driver = await page.inputValue("#number");
      await page.locator("figure svg").press("ArrowRight");
      if (!(await page.locator(".readout").textContent()).includes("Observed"))
        throw Error("Chart keyboard inspection failed");
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("Home overflow");
      await page.screenshot({
        path: "/private/tmp/apex-" + width + ".png",
        fullPage: true,
      });
      await page.click("#jump");
      await page.locator("article table").waitFor();
      if ((await page.inputValue("#driver")) !== driver)
        throw Error("Lost driver");
      await go(1, "article table");
      await page.locator("input[type=range]").fill("1");
      await go(2, "#channel");
      await page.selectOption("#channel", "rpm");
      await go(3, "form");
      await page.locator("form button").click();
      await page.locator("section button").click();
      await page.locator("table").waitFor();
      await go(5, "#channel");
      await go(6, "pre");
      await go(7, "#topic");
      await page.locator("form button").click();
      await page.locator("pre").waitFor();
      if (errors.length) throw Error(errors.join(","));
      console.log(width, "passed");
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
