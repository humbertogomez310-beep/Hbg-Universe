import assert from "node:assert/strict";
import test from "node:test";
import { findActiveLyricIndex, parseLrcLyrics } from "./karaokeLyrics.ts";

test("LRC parser reads minute-second timestamps and centiseconds", () => {
  assert.deepEqual(parseLrcLyrics("[00:01.25]Primera línea\n[01:02.5]Segunda línea"), [
    { timeMs: 1250, text: "Primera línea" },
    { timeMs: 62500, text: "Segunda línea" },
  ]);
});

test("LRC parser expands multiple timestamps and sorts out-of-order lines", () => {
  assert.deepEqual(parseLrcLyrics("[00:05.00][00:10.00]Estribillo\n[00:02.00]Inicio"), [
    { timeMs: 2000, text: "Inicio" },
    { timeMs: 5000, text: "Estribillo" },
    { timeMs: 10000, text: "Estribillo" },
  ]);
});

test("LRC parser ignores metadata, malformed timestamps and empty lines", () => {
  assert.deepEqual(parseLrcLyrics("[ar:Artista]\n[ti:Título]\n[99:99]Inválida\n[00:03.00]   "), []);
});

test("active lyric lookup handles before, exact, between and after timestamps", () => {
  const lines = parseLrcLyrics("[00:02.00]Uno\n[00:04.00]Dos\n[00:06.00]Tres");
  assert.equal(findActiveLyricIndex(lines, 1.99), -1);
  assert.equal(findActiveLyricIndex(lines, 2), 0);
  assert.equal(findActiveLyricIndex(lines, 5.5), 1);
  assert.equal(findActiveLyricIndex(lines, 20), 2);
  assert.equal(findActiveLyricIndex(lines, Number.NaN), -1);
});
