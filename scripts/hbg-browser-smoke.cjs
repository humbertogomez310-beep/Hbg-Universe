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

async function expectNoHorizontalOverflow(page, location) {
  const metrics = await page.evaluate(() => {
    const main = document.querySelector(".hbg-main");
    const panel = document.querySelector(".hbg-panel");
    return {
      viewport: window.innerWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      mainClientWidth: main?.clientWidth ?? null,
      mainScrollWidth: main?.scrollWidth ?? null,
      panelClientWidth: panel?.clientWidth ?? null,
      panelScrollWidth: panel?.scrollWidth ?? null,
    };
  });
  assert.ok(
    metrics.documentScrollWidth <= metrics.viewport + 1,
    `Document horizontal overflow at ${location}: ${JSON.stringify(metrics)}`
  );
  assert.ok(
    metrics.mainScrollWidth === null || metrics.mainClientWidth === null || metrics.mainScrollWidth <= metrics.mainClientWidth + 1,
    `Main panel horizontal overflow at ${location}: ${JSON.stringify(metrics)}`
  );
}

async function verifyOfflinePwa(page, context) {
  await page.waitForLoadState("load");
  await page.waitForFunction(
    () => "serviceWorker" in navigator && navigator.serviceWorker.controller !== null,
    null,
    { timeout: 20000 }
  );

  const forbiddenCacheEntries = await page.evaluate(async () => {
    const cacheNames = await caches.keys();
    const entries = (await Promise.all(cacheNames.map(async (name) => {
      const cache = await caches.open(name);
      return cache.keys();
    }))).flat();
    return entries
      .map((request) => new URL(request.url).pathname)
      .filter((pathname) =>
        pathname === "/version.json" ||
        pathname.startsWith("/api/") ||
        pathname.startsWith("/auth/")
      );
  });
  assert.deepEqual(
    forbiddenCacheEntries,
    [],
    `PWA cached a dynamic API/auth/version resource: ${forbiddenCacheEntries.join(", ")}`
  );

  await context.setOffline(true);
  const offlineResponse = await page.reload({ waitUntil: "domcontentloaded" });
  assert.ok(offlineResponse && offlineResponse.ok(), "PWA landing did not reload from offline cache");
  await expectVisible(page.locator(".hbg-cover-hero h1"), "PWA landing is unavailable offline");

  await page.locator(".hbg-cover-app-instinto").click();
  await expectVisible(page.locator(".hbg-app-experience-instinto"), "INSTINTO lazy chunk is unavailable offline");
  await page.getByRole("button", { name: "Volver a Universo HBG" }).click();
  await page.locator(".hbg-cover-app-vibra").click();
  await expectVisible(page.locator(".hbg-app-experience-vibra"), "VIBRA lazy chunk is unavailable offline");
  await page.getByRole("button", { name: "Volver a Universo HBG" }).click();
  await expectVisible(page.locator(".hbg-cover-hero h1"), "PWA did not return to landing offline");

  await context.setOffline(false);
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

        await expectNoHorizontalOverflow(page, `${viewport.name} landing`);
        if (viewport.name === "compact-mobile") await verifyOfflinePwa(page, context);

        await page.locator(".hbg-cover-app-instinto").click();
        await expectVisible(page.locator(".hbg-app-experience-instinto"), "INSTINTO module did not mount");
        assert.match(await page.locator(".hbg-topbar-module").innerText(), /INSTINTO/i);
        await expectNoHorizontalOverflow(page, `${viewport.name} INSTINTO`);

        await page.getByRole("button", { name: "Volver a Universo HBG" }).click();
        await expectVisible(page.locator(".hbg-cover-hero h1"), "Return from INSTINTO failed");

        await page.locator(".hbg-cover-app-vibra").click();
        await expectVisible(page.locator(".hbg-app-experience-vibra"), "VIBRA module did not mount");
        assert.match(await page.locator(".hbg-topbar-module").innerText(), /VIBRA/i);
        await expectNoHorizontalOverflow(page, `${viewport.name} VIBRA`);

        await page.getByRole("button", { name: "Volver a Universo HBG" }).click();
        await expectVisible(page.locator(".hbg-cover-hero h1"), "Return from VIBRA failed");

        await page.locator(".hbg-cover-service-core").click();
        await expectVisible(page.locator('[data-hbg-back-layer="core-panel"]'), "HBG CORE panel did not open");
        await expectNoHorizontalOverflow(page, `${viewport.name} HBG CORE`);
        await page.getByRole("button", { name: /VOLVER A UNIVERSO HBG/i }).click();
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
