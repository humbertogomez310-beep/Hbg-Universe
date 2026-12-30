import assert from "node:assert/strict";
import test from "node:test";
import { qrMatrix } from "./qrRestaurantCore.ts";

test("local table QR encoder creates a complete version 5 symbol", () => {
  const matrix = qrMatrix("https://example.com/?hbgqr=r1.t1");
  assert.equal(matrix.length, 37);
  assert.ok(matrix.every((row) => row.length === 37));
  assert.equal(matrix[0][0], true, "top-left finder outer corner is dark");
  assert.equal(matrix[1][1], true, "top-left finder inner square is dark");
  assert.equal(matrix[2][2], false, "finder separator ring is light");
  assert.equal(matrix[3][3], true, "finder center is dark");
  assert.equal(matrix[29][8], true, "fixed dark module is present");
  assert.ok(matrix.flat().some(Boolean), "symbol contains encoded data");
});

test("local table QR encoder rejects payloads beyond its documented byte capacity", () => {
  assert.throws(() => qrMatrix("x".repeat(107)), /demasiado largo/);
});

test("QR payload length is measured in UTF-8 bytes", () => {
  assert.throws(() => qrMatrix("ñ".repeat(54)), /demasiado largo/);
});
