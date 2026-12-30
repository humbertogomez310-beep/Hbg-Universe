import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./qrRestaurant.tsx", import.meta.url), "utf8");
const core = readFileSync(new URL("./qrRestaurantCore.ts", import.meta.url), "utf8");
const shell = readFileSync(new URL("../ui/Shell.tsx", import.meta.url), "utf8");
const coreTypes = readFileSync(new URL("../core/types.ts", import.meta.url), "utf8");
const sidebar = readFileSync(new URL("../ui/Sidebar.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../styles/qr-restaurant.css", import.meta.url), "utf8");

test("QR Restaurant persists editable menu, categories, prices and availability locally", () => {
  assert.match(source, /hbg_qr_restaurant_mvp_v1/);
  assert.match(source, /window\.localStorage\.setItem\(STORAGE_KEY, JSON\.stringify\(data\)\)/);
  assert.match(source, /const saveMenuItem =/);
  assert.match(source, /setItemCategory/);
  assert.match(source, /priceMinor: Math\.round\(price \* 100\)/);
  assert.match(source, /available: !entry\.available/);
});

test("QR Restaurant configures tables and creates local table-linked orders with all four required states", () => {
  for (const status of ["pending", "preparing", "ready", "delivered"]) assert.match(source, new RegExp(status));
  assert.match(source, /const addTable =/);
  assert.match(source, /const submitOrder =/);
  assert.match(source, /tableId: table\.id/);
  assert.match(source, /items: cartLines\.map/);
  assert.match(source, /function OrderList/);
  assert.match(source, /Cocina \/ Caja/);
});

test("QR Restaurant creates a QR locally without a remote QR service and parses table links", () => {
  assert.match(core, /export function qrMatrix/);
  assert.match(core, /reedSolomon/);
  assert.match(source, /function QRCode/);
  assert.match(source, /hbgqr=/);
  assert.match(source, /new URLSearchParams\(window\.location\.search\)/);
  assert.doesNotMatch(source, /quickchart|api\.qrserver|qr-code-generator\.com/i);
});

test("QR Restaurant is registered as a public HBG module in shell, type and sidebar", () => {
  assert.match(coreTypes, /"restaurant"/);
  assert.match(shell, /LazyRestaurantModule/);
  assert.match(shell, /restaurant:\s*\(/);
  assert.match(sidebar, /"restaurant"/);
});


test("QR Restaurant has one clear title and tabs that scroll without shrinking labels", () => {
  assert.doesNotMatch(source, /hbg-qr-kicker|UNIVERSO HBG · T7/);
  assert.match(source, /QR RESTAURANT/);
  assert.match(styles, /\.hbg-qr-tabs\{display:flex;flex-wrap:nowrap/);
  assert.match(styles, /\.hbg-qr-tabs button\{flex:0 0 auto;min-width:max-content\}/);
});
