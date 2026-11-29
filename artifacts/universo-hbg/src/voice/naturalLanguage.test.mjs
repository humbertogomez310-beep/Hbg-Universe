import assert from "node:assert/strict";
import test from "node:test";
import { interpretHbgUtterance, parseHbgIntent } from "./naturalLanguage.ts";

test("global voice intent recognizes natural song-creation verbs and conjugations", () => {
  const phrases = [
    "Oye INSTINTO, créame una canción",
    "Oye INSTINTO, hazme una canción",
    "Oye INSTINTO, quiero que me compongas una canción",
    "Oye INSTINTO, escribe una letra sobre mi vida",
    "por INSTINTO créame una canción",
    "INSTINTO, prepara una canción",
    "quiero una canción",
  ];

  for (const phrase of phrases) {
    assert.equal(parseHbgIntent(phrase).type, "CREATE_SONG", phrase);
  }
});

test("global voice intent preserves a song subject for the INSTINTO composer", () => {
  assert.deepEqual(
    parseHbgIntent("Oye INSTINTO, escribe una letra sobre mi vida"),
    { type: "CREATE_SONG", title: "Nueva canción", concept: "mi vida, mis sueños y mi camino" },
  );
  assert.deepEqual(
    parseHbgIntent("quiero que me compongas una canción sobre nuestra historia"),
    { type: "CREATE_SONG", title: "Nueva canción", concept: "nuestra historia" },
  );
});

test("voice wake phrase metadata is preserved while the natural-language intent is classified", () => {
  const result = interpretHbgUtterance("Oye INSTINTO, créame una canción");
  assert.equal(result.wakePhrasePresent, true);
  assert.equal(result.wakeTarget, "instinto");
  assert.equal(result.action.type, "CREATE_SONG");
  assert.equal(result.requiresClarification, false);
});

test("song creation remains distinct from music playback", () => {
  assert.equal(parseHbgIntent("créame una canción").type, "CREATE_SONG");
  assert.deepEqual(parseHbgIntent("reproduce una canción"), {
    type: "PLAY",
  });
});
