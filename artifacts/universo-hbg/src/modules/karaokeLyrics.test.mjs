import assert from "node:assert/strict";
import test from "node:test";
import { findActiveLyricIndex, parseLrcLyrics, parsePlainTextLyrics, parseSrtLyrics, parseLyricsFile } from "./karaokeLyrics.ts";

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

test("TXT lyrics receive estimated local timestamps",()=>{assert.deepEqual(parsePlainTextLyrics("Line one\\n\\nLine two\\nLine three",60),[{timeMs:0,text:"Line one"},{timeMs:20000,text:"Line two"},{timeMs:40000,text:"Line three"}]);assert.equal(parseLyricsFile("one\\ntwo","lyrics.txt",10).length,2);});
test("SRT cues convert into local synchronized lines",()=>{assert.deepEqual(parseSrtLyrics("1\\n00:00:02,500 --> 00:00:04,000\\nHello\\n\\n2\\n00:00:05,000 --> 00:00:06,000\\nWorld"),[{timeMs:2500,text:"Hello"},{timeMs:5000,text:"World"}]);});
