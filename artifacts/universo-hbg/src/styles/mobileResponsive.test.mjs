import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const css = await readFile(new URL("./mobile.css", import.meta.url), "utf8");
const auditCss = await readFile(new URL("./hbg-button-layout-audit.css", import.meta.url), "utf8");
const appEntry = await readFile(new URL("../App.tsx", import.meta.url), "utf8");

test("mobile layout retains responsive breakpoints and prevents horizontal shell overflow", () => {
  assert.match(css, /@media\s*\(max-width:\s*800px\)/);
  assert.match(css, /\.hbg-shell[\s\S]{0,180}grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.hbg-main[\s\S]{0,240}overflow-x:\s*hidden/);
  assert.match(css, /min-width:\s*0/);
});

test("mobile chat composer accounts for safe areas and keyboard viewport", () => {
  assert.match(css, /100dvh/);
  assert.match(css, /env\(safe-area-inset-bottom/);
  assert.match(css, /\.hbg-core-chat-messages[\s\S]{0,300}overflow-y:\s*auto/);
  assert.match(css, /\.hbg-core-chat-input[\s\S]{0,600}min-height:\s*44px|\.hbg-core-composer-field[\s\S]{0,600}min-height:\s*44px/);
});

test("mobile form controls avoid iOS zoom and support touch manipulation", () => {
  assert.match(css, /font-size:\s*16px/);
  assert.match(css, /touch-action:\s*manipulation/);
  assert.match(css, /min-height:\s*44px/);
});

test("mobile layout does not retain a fixed-right local AI toast overlay", () => {
  assert.doesNotMatch(css, /hbg-local-ai-toast/);
  assert.match(css, /@media\s*\(max-width:\s*800px\)/);
});


test("shared button audit stylesheet is loaded and wraps controls instead of clipping them", () => {
  assert.match(appEntry, /hbg-button-layout-audit\.css/);
  assert.match(auditCss, /\.hbg-app-experience button[\s\S]*?min-width:\s*0/);
  assert.match(auditCss, /flex-wrap:\s*wrap/);
  assert.match(auditCss, /overflow-wrap:\s*anywhere/);
  assert.match(auditCss, /@media\(max-width:720px\)/);
  assert.match(auditCss, /\.hbg-profile-share-actions button:disabled/);
});
