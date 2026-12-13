"use strict";

const assert = require("node:assert/strict");
const { chromium } = require(process.env.HBG_PLAYWRIGHT_MODULE);

const BASE_URL = process.env.HBG_BROWSER_BASE_URL || "http://127.0.0.1:4173";
const VIEWPORTS = [
  { name: "compact-mobile", width: 320, height: 640 },
  { name: "standard-mobile", width: 360, height: 800 },
  { name: "large-mobile", width: 412, height: 915 },
  { name: "tablet-portrait", width: 768, height: 1024 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "desktop", width: 1366, height: 768 },
];

async function expectVisible(locator, message) {
  await locator.waitFor({ state: "visible", timeout: 15000 });
  assert.equal(await locator.isVisible(), true, message);
}

async function run() {
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const failures = [];

  try {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));

      try {
        const response = await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
        assert.ok(response && response.ok(), `Landing HTTP response failed at ${viewport.name}`);
        assert.equal(await page.title(), "UNIVERSO HBG");
        await expectVisible(page.locator(".hbg-cover-hero h1"), "HBG landing hero is not visible");
        await expectVisible(page.locator(".hbg-cover-app-instinto"), "INSTINTO card is not visible");
        await expectVisible(page.locator(".hbg-cover-app-vibra"), "VIBRA card is not visible");

        const publicText = await page.locator("body").innerText();
        assert.ok(!/TERMINADOR/i.test(publicText), "TERMINADOR leaked into the public landing");

        if (viewport.width > 800) {
          const sidebarText = await page.locator(".hbg-sidebar").innerText();
          assert.ok(!/TERMINADOR/i.test(sidebarText), "TERMINADOR leaked into public sidebar");
        }

        const initialOverflow = await page.evaluate(() =>
          document.documentElement.scrollWidth > window.innerWidth + 1
        );
        assert.equal(initialOverflow, false, `Horizontal overflow on landing at ${viewport.name}`);

        await page.locator(".hbg-cover-app-instinto").click();
        await expectVisible(page.locator(".hbg-app-experience-instinto"), "INSTINTO module did not mount");
        assert.match(await page.locator(".hbg-topbar-module").innerText(), /INSTINTO/i);

        await page.getByRole("button", { name: "Volver a Universo HBG" }).click();
        await expectVisible(page.locator(".hbg-cover-hero h1"), "Return from INSTINTO failed");

        await page.locator(".hbg-cover-app-vibra").click();
        await expectVisible(page.locator(".hbg-app-experience-vibra"), "VIBRA module did not mount");
        assert.match(await page.locator(".hbg-topbar-module").innerText(), /VIBRA/i);

        await page.getByRole("button", { name: "Volver a Universo HBG" }).click();
        await expectVisible(page.locator(".hbg-cover-hero h1"), "Return from VIBRA failed");

        await page.locator(".hbg-cover-service-core").click();
        await expectVisible(page.locator('[data-hbg-back-layer="core-panel"]'), "HBG CORE panel did not open");
        const coreBack = page.getByRole("button", { name: /VOLVER A UNIVERSO HBG/i });
        const layoutDiagnostic = await page.evaluate(() => {
          const rect = (selector) => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const r = element.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
          };
          const back = document.querySelector(".hbg-landing-back");
          const r = back?.getBoundingClientRect();
          const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
          return {
            viewport: { width: innerWidth, height: innerHeight },
            shellRows: getComputedStyle(document.querySelector(".hbg-shell")).gridTemplateRows,
            header: rect(".hbg-topbar"),
            main: rect(".hbg-main"),
            panel: rect(".hbg-panel"),
            back: rect(".hbg-landing-back"),
            hitTarget: hit ? { tag: hit.tagName, className: typeof hit.className === "string" ? hit.className : "", text: hit.textContent?.trim().slice(0, 80) } : null,
          };
        });
        process.stdout.write(`LAYOUT ${JSON.stringify(layoutDiagnostic)}\\n`);
        await coreBack.click();
        await expectVisible(page.locator(".hbg-cover-hero h1"), "Return from HBG CORE failed");

        assert.deepEqual(pageErrors, [], `Uncaught browser errors at ${viewport.name}: ${pageErrors.join("; ")}`);
        process.stdout.write(`PASS ${viewport.name} (${viewport.width}x${viewport.height})\n`);
      } catch (error) {
        failures.push(`${viewport.name}: ${error.stack || error.message}`);
        process.stderr.write(`FAIL ${viewport.name}: ${error.message}\n`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  if (failures.length) {
    process.stderr.write(`\nBrowser smoke failures:\n${failures.join("\n\n")}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`\nAll ${VIEWPORTS.length} browser viewport flows passed.\n`);
  }
}

run().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
