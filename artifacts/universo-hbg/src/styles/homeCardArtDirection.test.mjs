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

test("HBG Core and ADN Digital remain reachable from Home while frozen T7 stays absent", () => {
  assert.match(landing, /id: "core", title: "HBG CORE"/);
  assert.match(landing, /hbg-home-adn-link/);
  assert.match(landing, /onSelect\("dna"\)/);
  assert.doesNotMatch(landing, /id: "restaurant"|QR RESTAURANT/);
  assert.match(styles, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});


test("Home card artwork rules target the actual image wrapper and scale down responsively", () => {
  assert.match(overrides, /hbg-home-dashboard \.hbg-home-app-card[\s\S]*?min-height:258px/);
  assert.match(styles, /\.hbg-home-app-image-wrap\{[\s\S]*?height:172px/);
  assert.match(styles, /\.hbg-home-app-image\{[\s\S]*?object-fit:cover/);
  assert.match(styles, /@media\(max-width:650px\)\{\.hbg-home-app-image-wrap\{height:112px/);
  assert.match(styles, /@media\(max-width:390px\)\{\.hbg-home-app-image-wrap\{height:105px/);
  assert.match(landing, /hbg-home-app-art-vibra/);
  assert.match(landing, /hbg-home-app-art-autodj/);
  assert.doesNotMatch(landing, /qr-restaurant/);
});

test("Home quick settings menu dismisses on outside pointer and Escape", () => {
  assert.match(landing, /homeSettingsMenuRef = useRef/);
  assert.match(landing, /document\.addEventListener\("pointerdown"/);
  assert.match(landing, /event\.key === "Escape"/);
  assert.match(landing, /aria-haspopup="menu"/);
});


test("Home settings menu supports arrow-key navigation and exposes its controlled menu", () => {
  assert.match(landing, /event\.key === "ArrowDown"/);
  assert.match(landing, /event\.key === "ArrowUp"/);
  assert.match(landing, /aria-controls="hbg-home-settings-menu"/);
});
