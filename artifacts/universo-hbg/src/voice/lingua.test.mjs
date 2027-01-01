import assert from "node:assert/strict";
import test from "node:test";
import { hasHbgWakePhrase, inspectUtterance, interpretUtterance, normalizeUtterance, parseIntent } from "./lingua.ts";
import { createInstintoLearningProfile, recordConfirmedIntent } from "../modules/instintoLearning.ts";
import { readVoiceMode, shouldAcceptBrowserVoiceResult, isWakeOnlyUtterance } from "./voiceMode.ts";

test("HBG LINGUA normalizes accents, punctuation and repeated spaces", () => {
  assert.equal(normalizeUtterance("  BÁJALE,   UN POQUITO!!! "), "bajale un poquito");
});

test("HBG LINGUA recognizes HBG, VIBRA and INSTINTO invocation prefixes", () => {
  assert.equal(normalizeUtterance("Oye HBG, sube el volumen"), "sube el volumen");
  assert.deepEqual(inspectUtterance("Oye HBG, abre INSTINTO"), {
    raw: "Oye HBG, abre INSTINTO",
    text: "abre instinto",
    wakePhrasePresent: true,
    wakeTarget: "hbg",
  });
  assert.deepEqual(inspectUtterance("Oye VIBRA, pon música alegre").wakeTarget, "vibra");
  assert.deepEqual(inspectUtterance("Hey VIBRA, pon música alegre").wakeTarget, "vibra");
  assert.deepEqual(inspectUtterance("Hola INSTINTO, crea una canción").wakeTarget, "instinto");
  assert.deepEqual(inspectUtterance("Okey INSTINTO, crea una canción").wakeTarget, "instinto");
  assert.deepEqual(inspectUtterance("Oye INSTINTO, crea una canción").wakeTarget, "instinto");
  for (const phrase of ["Hola HBG", "Hey HBG", "Ok HBG", "holaaaa hbg", "heyyyy vibra", "okkk instintooo", "ola vibra", "ei instinto", "heyyyy,   vibra", "okkk, hbg", "holaaaa instintooo"]) {
    const result = inspectUtterance(phrase);
    assert.equal(result.wakePhrasePresent, true, phrase);
    assert.ok(result.wakeTarget, phrase);
  }
});

test("HBG LINGUA requires a greeting prefix and preserves the supported wake variants", () => {
  assert.equal(inspectUtterance("ayer dije oye hbg").wakePhrasePresent, false);
  for (const phrase of ["oye HBG", "hey hache be ge", "hola ache be g", "okey h b g", "okay a b g", "ok HBG"]) {
    assert.equal(hasHbgWakePhrase(phrase), true, phrase);
    assert.equal(inspectUtterance(phrase).wakeTarget, "hbg", phrase);
  }
  for (const phrase of ["HBG", "HBG siguiente", "hache be ge", "la canción dice HBG siguiente"]) assert.equal(hasHbgWakePhrase(phrase), false, phrase);
});

test("HBG LINGUA classifies volume changes as persistent user intent", () => {
  const lower = interpretUtterance("Oye HBG, bájale un poquito");
  assert.equal(lower.action.type, "ADJUST_VOLUME");
  assert.equal(lower.effect, "persistent");
  assert.equal(lower.wakePhrasePresent, true);
  assert.equal(lower.requiresClarification, false);

  const exact = interpretUtterance("Oye HBG, pon el volumen al 45%");
  assert.deepEqual(exact.action, { type: "SET_VOLUME", volume: 45 });
  assert.equal(exact.effect, "persistent");

  const relative = interpretUtterance("Oye HBG, sube el volumen");
  assert.deepEqual(relative.action, { type: "ADJUST_VOLUME", delta: 10 });
  assert.equal(relative.requiresClarification, false);
});

test("HBG LINGUA requests clarification instead of guessing unknown intent", () => {
  const result = interpretUtterance("haz algo con el audio");
  assert.equal(result.action.type, "UNKNOWN");
  assert.equal(result.effect, "unknown");
  assert.equal(result.requiresClarification, true);
});

test("HBG LINGUA prioritizes pause commands over song-title matching", () => {
  const phrases = [
    "Pausa",
    "Páusalo",
    "Pon pausa",
    "Pon en pausa",
    "Ponlo en pausa",
    "Ponla en pausa",
    "Detén la música",
    "Para la reproducción",
    "Oye HBG, páusalo",
  ];
  for (const phrase of phrases) {
    assert.deepEqual(
      interpretUtterance(phrase).action,
      { type: "PAUSE" },
      `Expected "${phrase}" to be classified as PAUSE`,
    );
  }
});

test("HBG LINGUA recognizes natural resume variants", () => {
  const phrases = [
    "Continúa",
    "Sigue reproduciendo",
    "Reanúdalo",
    "Reanúdala",
    "Quita la pausa",
  ];
  for (const phrase of phrases) {
    assert.deepEqual(
      interpretUtterance(phrase).action,
      { type: "RESUME" },
      `Expected "${phrase}" to be classified as RESUME`,
    );
  }
});

test("HBG LINGUA understands common natural ways to ask VIBRA to play music", () => {
  for (const phrase of [
    "Pon música",
    "Pon la música",
    "Ponme música",
    "Ponme algo de música",
    "Reproduce música",
    "Quiero música",
    "Quiero escuchar música",
    "Me gustaría escuchar la música",
    "Me puedes poner música",
    "Podrías reproducir la música",
    "Quiero que pongas música",
    "Vamos a escuchar música",
    "Haz sonar la música",
    "Pon música por favor",
    "Reproduce algo de música porfa",
  ]) {
    assert.deepEqual(
      interpretUtterance("Oye HBG, " + phrase).action,
      { type: "PLAY" },
      `Expected "${phrase}" to be classified as PLAY`,
    );
  }
});

test("HBG LINGUA classifies direct play requests consistently and extracts explicit song titles", () => {
  for (const phrase of ["Dale play", "Ponle play", "Pon al play"]) {
    assert.equal(interpretUtterance(phrase).action.type, "PLAY", phrase);
  }
  assert.deepEqual(interpretUtterance("Crea una canción titulada Mi camino").action, {
    type: "CREATE_SONG",
    title: "Mi camino",
    concept: "mi historia, mis sueños y mi camino",
  });
  assert.deepEqual(interpretUtterance("Hazme una rola llamada Nuestra historia").action, {
    type: "CREATE_SONG",
    title: "Nuestra historia",
    concept: "mi historia, mis sueños y mi camino",
  });
});

// Natural-language variants cover both feminine and masculine article usage.
test("HBG LINGUA distinguishes creating a saved lyric draft from generating a full song", () => {
  assert.deepEqual(interpretUtterance("Crea una letra titulada Mi camino").action, {
    type: "CREATE_LYRIC_DRAFT",
    title: "Mi camino",
  });
  assert.deepEqual(interpretUtterance("Prepara un borrador de letra llamado Nuestra historia").action, {
    type: "CREATE_LYRIC_DRAFT",
    title: "Nuestra historia",
  });
});

test("HBG LINGUA keeps named song requests as track searches after control priority", () => {
  assert.deepEqual(interpretUtterance("Pon Despacito").action, {
    type: "PLAY_TRACK",
    query: "despacito",
  });
});

test("HBG LINGUA routes INSTINTO idea requests with bounded context", () => {
  assert.deepEqual(
    interpretUtterance("Genera una idea sobre mi próximo proyecto").action,
    { type: "INSTINTO_IDEA", context: "mi próximo proyecto" },
  );
});

test("HBG LINGUA recognizes hook, chorus and rhyme draft requests", () => {
  for (const phrase of ["Dame un hook", "Prepara un coro", "Genera una rima"]) {
    assert.deepEqual(
      interpretUtterance(phrase).action,
      { type: "INSTINTO_HOOK" },
      `Expected "${phrase}" to route to INSTINTO`,
    );
  }
});

test("HBG LINGUA preserves user direction when asking for more energy or singing", () => {
  assert.deepEqual(interpretUtterance("Más bailable").action, {
    type: "SET_DIRECTION",
    text: "Más bailable",
  });
  assert.deepEqual(interpretUtterance("Más para cantar").action, {
    type: "SET_DIRECTION",
    text: "Más para cantar",
  });
  assert.deepEqual(interpretUtterance("Pon música viejita").action, {
    type: "SET_DIRECTION",
    text: "Pon música viejita",
  });
  assert.deepEqual(interpretUtterance("Pon música para brincar").action, {
    type: "SET_DIRECTION",
    text: "Pon música para brincar",
  });
  assert.deepEqual(interpretUtterance("Pon música para tomar").action, {
    type: "SET_DIRECTION",
    text: "Pon música para tomar",
  });
});


test("HBG LINGUA recognizes questions about why Auto DJ selected a track", () => {
  for (const phrase of ["¿Por qué esta canción?", "¿Por qué pone esa canción?", "¿Por qué puso esa canción?", "¿Por qué eligió esta pista?"]) {
    assert.deepEqual(interpretUtterance(phrase).action, { type: "WHY_TRACK" });
  }
});

test("HBG LINGUA routes direct mood requests to real Mood Engine categories", () => {
  assert.deepEqual(interpretUtterance("Pon música alegre").action, { type: "SET_MOOD", mood: "happy" });
  assert.deepEqual(interpretUtterance("Pon música triste").action, { type: "SET_MOOD", mood: "sad" });
  assert.deepEqual(interpretUtterance("Pon música romántica").action, { type: "SET_MOOD", mood: "romantic" });
  assert.deepEqual(interpretUtterance("Pon música bailable").action, { type: "SET_MOOD", mood: "dance" });
  assert.deepEqual(interpretUtterance("Pon música para cantar").action, { type: "SET_MOOD", mood: "sing" });
  assert.deepEqual(interpretUtterance("Pon música ambiental").action, { type: "SET_MOOD", mood: "ambient" });
  assert.deepEqual(interpretUtterance("Pon música para bailar").action, { type: "SET_MOOD", mood: "dance" });
  assert.deepEqual(interpretUtterance("Pon música tranquila").action, { type: "SET_MOOD", mood: "chill" });
  assert.deepEqual(interpretUtterance("Pon música para cantar").action, { type: "SET_MOOD", mood: "sing" });
});

test("HBG LINGUA recognizes global cancellation separately from pause and shutdown", () => {
  for (const phrase of [
    "Cancela",
    "Cancelar",
    "Cancela la orden",
    "Cancela la tarea",
    "Cancela eso",
    "Cancela todo",
    "Detente",
    "Detén la orden",
    "Interrumpe la tarea",
    "Oye HBG, cancela",
    "Cancela por favor",
  ]) {
    assert.equal(interpretUtterance(phrase).action.type, "CANCEL", phrase);
  }
  assert.equal(interpretUtterance("Pausa").action.type, "PAUSE");
  assert.equal(interpretUtterance("Apágate").action.type, "SHUTDOWN_VOICE");
});

test("HBG LINGUA distinguishes wake-word standby from fully disabling the microphone", () => {
  for (const phrase of ["Apágate", "Oye HBG, apágate", "Duerme", "Entra en espera"]) {
    assert.equal(interpretUtterance(phrase).action.type, "SHUTDOWN_VOICE", phrase);
  }
  for (const phrase of [
    "Deja de escuchar",
    "Desactiva Manos Libres",
    "Desactiva la escucha",
    "Ya no escuches",
    "Apaga el micrófono",
  ]) {
    assert.equal(interpretUtterance(phrase).action.type, "DISABLE_VOICE_WAKE", phrase);
  }
  assert.equal(interpretUtterance("Detén la música").action.type, "PAUSE");
});

test("HBG LINGUA navigates to INSTINTO and returns to the main menu using natural phrases", () => {
  for (const phrase of [
    "Abre INSTINTO",
    "Llévame a INSTINTO",
    "Entra a INSTINTO",
    "Cambia a INSTINTO",
    "Abre la aplicación de INSTINTO",
  ]) {
    assert.deepEqual(interpretUtterance(phrase).action, { type: "NAVIGATE", module: "instinto" }, phrase);
  }
  for (const phrase of [
    "Regresa al menú principal",
    "Vuelve al inicio",
    "Llévame a HBG Core",
    "Abre el centro de control",
  ]) {
    assert.deepEqual(interpretUtterance(phrase).action, { type: "NAVIGATE", module: "universo" }, phrase);
  }
});

test("HBG LINGUA requires the prefix before every directly invoked module", () => {
  assert.equal(inspectUtterance("HBG").wakePhrasePresent, false);
  assert.equal(inspectUtterance("HBG siguiente").wakePhrasePresent, false);
  assert.equal(interpretUtterance("Oye HBG, sube el volumen").action.type, "ADJUST_VOLUME");
  assert.equal(interpretUtterance("Hey VIBRA, pausa").wakeTarget, "vibra");
  assert.equal(interpretUtterance("Hola INSTINTO, crea una canción").wakeTarget, "instinto");
  assert.equal(interpretUtterance("Ok INSTINTO, créame una canción").action.type, "CREATE_SONG");
});

test("HBG LINGUA recognizes colloquial Spanish song creation aliases", () => {
  for (const phrase of [
    "Inventa una rola",
    "Invéntame una rola",
    "Ármame una canción",
    "Quiero que inventes una canción",
  ]) {
    assert.equal(interpretUtterance(phrase).action.type, "CREATE_SONG", phrase);
  }
});

test("HBG LINGUA routes natural song creation through the single global classifier", () => {
  assert.deepEqual(
    interpretUtterance("oye HBG, quiero que me compongas una canción sobre nuestra historia").action,
    { type: "CREATE_SONG", title: "Nueva canción", concept: "nuestra historia" },
  );
  assert.deepEqual(
    interpretUtterance("Oye INSTINTO, créame una canción").action,
    { type: "CREATE_SONG", title: "Nueva canción", concept: "mi historia, mis sueños y mi camino" },
  );
  assert.equal(interpretUtterance("reproduce una canción").action.type, "PLAY");
});


test("HBG LINGUA recognizes phonetic acronym transcriptions only with a valid prefix", () => {
  for (const phrase of ["Oye HVG", "Hey hache be ge", "Hola hache ve ge", "Okey H B G", "Okay A B G", "Ok ache be g"]) {
    const result = inspectUtterance(phrase);
    assert.equal(result.wakePhrasePresent, true, phrase);
    assert.equal(result.wakeTarget, "hbg", phrase);
    assert.equal(result.text, "", phrase);
  }
  for (const phrase of ["HVG", "Hache be ge", "H B G", "la canción dice HBG siguiente"]) assert.equal(hasHbgWakePhrase(phrase), false, phrase);
  assert.equal(interpretUtterance("oye HVG, créame una canción").action.type, "CREATE_SONG");
});

test("HBG LINGUA recognizes common spoken song creation variants and extracts the subject", () => {
  const cases = [
    ["hazme una canción", "mi historia, mis sueños y mi camino"],
    ["crea una canción sobre mi vida", "mi vida"],
    ["puedes hacerme una canción para mi familia", "mi familia"],
    ["me puedes hacer una canción para mi madre", "mi madre"],
    ["quiero que hagas una canción que trate de mis recuerdos", "mis recuerdos"],
    ["quiero que me escribas una canción acerca de mis sueños", "mis sueños"],
    ["componme una nueva canción", "mi historia, mis sueños y mi camino"],
  ];
  for (const [phrase, concept] of cases) {
    const action = interpretUtterance(phrase).action;
    assert.equal(action.type, "CREATE_SONG", phrase);
    assert.equal(action.concept, concept, phrase);
  }
});


test("HBG LINGUA uses shared confirmed examples only when fixed rules cannot classify the phrase", () => {
  const learned = recordConfirmedIntent(createInstintoLearningProfile(), "pon la rola", "PLAY", "vibra");
  const result = interpretUtterance("quiero que suene la rola", learned);
  assert.deepEqual(result.action, { type: "PLAY" });
  assert.equal(result.engine, "HBG_LINGUA_ADAPTIVE_V1");
  assert.equal(interpretUtterance("borra mis archivos", learned).action.type, "UNKNOWN");
});

test("HBG LINGUA reuses learned DJ direction intent while preserving the user's new request", () => {
  const learned = recordConfirmedIntent(createInstintoLearningProfile(), "pon algo para cantar", "SET_DIRECTION", "vibra");
  assert.deepEqual(interpretUtterance("ponme algo cantable", learned).action, {
    type: "SET_DIRECTION",
    text: "ponme algo cantable",
  });
});

test("bare and prefixed HBG command text strips the wake phrase", () => {
  assert.equal(inspectUtterance("hey hache be ge, pausa").text, "pausa");
  assert.equal(inspectUtterance("Hola HBG, pausa").text, "pausa");
  assert.equal(interpretUtterance("okey HBG pausa").action.type, "PAUSE");
  const wakeOnly = interpretUtterance("Hey HBG");
  assert.equal(isWakeOnlyUtterance({ wakePhrasePresent: wakeOnly.wakePhrasePresent, commandText: wakeOnly.normalizedText }), true);
  const prefixedPause = interpretUtterance("Hola HBG, pausa");
  assert.equal(isWakeOnlyUtterance({ wakePhrasePresent: prefixedPause.wakePhrasePresent, commandText: prefixedPause.normalizedText }), false);
  assert.equal(prefixedPause.wakePhrasePresent, true);
  assert.equal(prefixedPause.action.type, "PAUSE");
  assert.equal(interpretUtterance("Ok HBG, siguiente").action.type, "NEXT");
  assert.equal(shouldAcceptBrowserVoiceResult({ voiceMode: "wake-word", buttonAuthorized: false, wakePhrasePresent: prefixedPause.wakePhrasePresent }), true);
});

test("VIBRA wake phrase requires an explicit greeting before HBG", () => {
  for (const phrase of ["Oye HBG", "Hey HBG", "Hola HBG", "OK HBG", "Ok HBG, pausa"]) {
    assert.equal(inspectUtterance(phrase).wakePhrasePresent, true, phrase);
    assert.equal(inspectUtterance(phrase).wakeTarget, "hbg", phrase);
  }
  for (const phrase of ["HBG", "HBG pausa", "solo HBG"]) {
    assert.equal(inspectUtterance(phrase).wakePhrasePresent, false, phrase);
  }
});

test("wake sessions accept chained unprefixed commands but standby ignores them", () => {
  assert.equal(shouldAcceptBrowserVoiceResult({ voiceMode: "wake-word", buttonAuthorized: false, wakePhrasePresent: false }), false);
  assert.equal(shouldAcceptBrowserVoiceResult({ voiceMode: "wake-word", buttonAuthorized: false, wakePhrasePresent: false, sessionActive: true }), true);
  assert.equal(shouldAcceptBrowserVoiceResult({ voiceMode: "wake-word", buttonAuthorized: false, wakePhrasePresent: true }), true);
  assert.equal(shouldAcceptBrowserVoiceResult({ voiceMode: "push-to-talk", buttonAuthorized: false, wakePhrasePresent: true, sessionActive: true }), false);
  assert.equal(shouldAcceptBrowserVoiceResult({ voiceMode: "push-to-talk", buttonAuthorized: true, wakePhrasePresent: false }), true);
  assert.equal(readVoiceMode({ getItem: () => null }), "wake-word");
});


test("HBG LINGUA distinguishes free-music discovery, named searches and direct playback", () => {
  assert.deepEqual(parseIntent("Hola HBG, busca música gratuita"), { type: "SEARCH_FREE_MUSIC" });
  assert.deepEqual(parseIntent("Oye HBG, busca música gratis para bailar"), { type: "SEARCH_FREE_MUSIC", query: "bailar" });
  assert.deepEqual(parseIntent("Hey HBG, búscame Despacito"), { type: "SEARCH_MUSIC", query: "despacito" });
  assert.deepEqual(parseIntent("OK HBG, encuentra la canción Eres"), { type: "SEARCH_MUSIC", query: "eres" });
  assert.deepEqual(parseIntent("Oye HBG, reproduce Despacito"), { type: "PLAY_TRACK", query: "despacito" });
});


test("HBG LINGUA treats a bare music-style answer as a playback direction", () => {
  assert.deepEqual(parseIntent("música para bailar"), { type: "SET_DIRECTION", text: "música para bailar" });
  assert.deepEqual(parseIntent("rock"), { type: "SET_DIRECTION", text: "rock" });
  assert.deepEqual(parseIntent("música romántica de los noventa"), { type: "SET_DIRECTION", text: "música romántica de los noventa" });
});


test("bare decade and genre requests are music directions", () => {
  assert.deepEqual(parseIntent("noventas"), { type: "SET_DIRECTION", text: "noventas" });
  assert.deepEqual(parseIntent("música para bailar de los ochenta"), { type: "SET_DIRECTION", text: "música para bailar de los ochenta" });
});


test("HBG LINGUA recognizes explicit device music scan commands", () => {
  assert.deepEqual(parseIntent("Hola HBG, escanea mi música"), { type: "SCAN_MUSIC_LIBRARY" });
  assert.deepEqual(parseIntent("Oye HBG, importa mi biblioteca musical"), { type: "SCAN_MUSIC_LIBRARY" });
  assert.deepEqual(parseIntent("Hey HBG, busca música gratuita"), { type: "SEARCH_FREE_MUSIC" });
});


test("wake phrase alone arms HBG but does not request a music-library scan", () => {
  assert.equal(inspectUtterance("Hola HBG").wakePhrasePresent, true);
  assert.notEqual(parseIntent("Hola HBG").type, "SCAN_MUSIC_LIBRARY");
});


test("corridos and regional Mexican genres are recognized as music directions, not track-title lookups", () => {
  assert.deepEqual(parseIntent("ponme corridos"), { type: "SET_DIRECTION", text: "ponme corridos" });
  assert.deepEqual(parseIntent("pon corridos tumbados"), { type: "SET_DIRECTION", text: "pon corridos tumbados" });
  assert.deepEqual(parseIntent("quiero regional mexicano"), { type: "SET_DIRECTION", text: "quiero regional mexicano" });
  assert.deepEqual(parseIntent("regional mexicano"), { type: "SET_DIRECTION", text: "regional mexicano" });
});


test("HBG LINGUA can navigate to every public module from any screen", () => {
  const cases = [
    ["AUTO DJ", "autodj"],
    ["mi perfil", "profile"],
    ["ADN digital", "dna"],
    ["QR Restaurant", "restaurant"],
    ["VIBRA", "vibra"],
    ["INSTINTO", "instinto"],
    ["HBG Core", "universo"],
  ];
  for (const [phrase, module] of cases) {
    assert.deepEqual(
      interpretUtterance("Oye HBG, abre " + phrase).action,
      { type: "NAVIGATE", module },
      phrase,
    );
  }
});

test("Terminador navigation is recognized but remains subject to the Shell OWNER gate", () => {
  assert.deepEqual(parseIntent("abre Terminador"), { type: "NAVIGATE", module: "terminador" });
  assert.equal(parseIntent("qué hace Terminador").type, "CAPABILITIES");
});
