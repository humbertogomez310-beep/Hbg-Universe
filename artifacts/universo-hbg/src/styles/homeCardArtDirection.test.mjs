import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const landing = readFileSync(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("./hbg-home-dashboard.css", import.meta.url), "utf8");
const overrides = readFileSync(new URL("./owner-clean-ui.css", import.meta.url), "utf8");

test("Home module cards use the dedicated app artwork assets", () => {
  assert.match(landing, /hbg-home-app-image/);
  assert.match(landing, /hbg-apps/);
  assert.match(landing, /hbg-home-app-card/);
});


test("Home cards retain keyboard focus and accessible reduced-motion support", () => {
  assert.match(styles, /\.hbg-home-app-card:focus-visible/);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});

test("Home module cards use restrained premium surfaces and mobile layouts", () => {
  assert.match(styles, /rgba\(20,27,48,.96\)/);
  assert.match(styles, /border-radius:22px/);
  assert.match(styles, /@media\(max-width:650px\)/);
  assert.match(styles, /hbg-home-app-instinto/);
  assert.match(styles, /hbg-home-app-vibra/);
});

test("HBG Core and QR Restaurant retain distinct cards at the end of the aligned grid", () => {
  assert.match(landing, /id: "core", title: "HBG CORE"/);
  assert.match(landing, /id: "restaurant", title: "QR RESTAURANT"/);
  assert.match(styles, /grid-template-columns:repeat\\(3,minmax\\(0,1fr\\)\\)/);
});


test("Owner visual overrides restore full-size card artwork and visible copy on mobile", () => {
  assert.match(overrides, /hbg-home-dashboard \.hbg-home-app-card[\s\S]*?min-height:258px/);
  assert.match(overrides, /hbg-home-dashboard \.hbg-home-app-vibra \.hbg-home-app-art[\s\S]*?height:145px/);
  assert.match(overrides, /hbg-home-dashboard \.hbg-home-app-copy small \{\s*display:block!important/);
  assert.match(overrides, /@media\(max-width:420px\)/);
  assert.match(overrides, /max-height:96px!important/);
});
