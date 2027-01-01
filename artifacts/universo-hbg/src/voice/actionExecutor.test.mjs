import assert from "node:assert/strict";
import test from "node:test";
import { hbgCore } from "../core/hbgCore.ts";
import { executeVoiceAction } from "./actionExecutor.ts";

test("global voice executor routes navigation through the shell action", async () => {
  hbgCore.setModule("universo");
  let received;
  const unregister = hbgCore.registerAction("universe.navigate", (payload) => {
    received = payload;
    hbgCore.setModule(payload.module);
    return { success: true, data: { module: payload.module } };
  });
  try {
    const result = await executeVoiceAction({ type: "NAVIGATE", module: "instinto" });
    assert.equal(hbgCore.getModule(), "instinto");
    assert.deepEqual(received, { module: "instinto" });
    assert.match(result, /INSTINTO/i);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("global voice executor explains capabilities and module information", async () => {
  const capabilities = await executeVoiceAction({ type: "CAPABILITIES" });
  assert.match(capabilities, /INSTINTO/);
  assert.match(capabilities, /VIBRA/);
  for (const label of ["AUTO DJ", "PERFIL", "ADN DIGITAL", "QR RESTAURANT"]) assert.match(capabilities, new RegExp(label));

  const info = await executeVoiceAction({ type: "APP_INFO", module: "vibra" });
  assert.match(info, /VIBRA/i);
});

test("global voice executor creates and persists a lyric draft through INSTINTO", async () => {
  const received = [];
  const unregister = hbgCore.registerAction("instinto.createLyricDraft", (payload) => {
    received.push(payload);
    return { success: true, data: { title: payload.title, module: "instinto" } };
  });
  try {
    const result = await executeVoiceAction({ type: "CREATE_LYRIC_DRAFT", title: "Mi camino" });
    assert.equal(hbgCore.getModule(), "instinto");
    assert.match(result, /Mi camino.*creado y guardado/i);
    assert.deepEqual(received, [{ title: "Mi camino" }]);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("global voice executor creates a real song through the INSTINTO songwriter", async () => {
  const received = [];
  const unregister = hbgCore.registerAction("instinto.createSong", (payload) => {
    received.push(payload);
    return {
      success: true,
      data: { message: "Canción creada y guardada en INSTINTO." },
    };
  });

  try {
    const result = await executeVoiceAction({
      type: "CREATE_SONG",
      title: "Mi historia",
      concept: "mi historia, mis sueños y mi camino",
    });
    assert.equal(hbgCore.getModule(), "instinto");
    assert.match(result, /Canción creada y guardada/i);
    assert.deepEqual(received, [{
      title: "Mi historia",
      concept: "mi historia, mis sueños y mi camino",
    }]);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("global voice executor sends idea generation to the INSTINTO action", async () => {
  const received = [];
  const unregister = hbgCore.registerAction("instinto.generateIdea", (payload) => {
    received.push(payload);
    return { success: true, data: { category: "ideas" } };
  });

  try {
    const result = await executeVoiceAction({
      type: "INSTINTO_IDEA",
      context: "mi próximo proyecto",
    });
    assert.equal(hbgCore.getModule(), "instinto");
    assert.match(result, /idea en el borrador/i);
    assert.deepEqual(received, [{ context: "mi próximo proyecto" }]);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("global voice executor sends hook generation to the INSTINTO action", async () => {
  let calls = 0;
  const unregister = hbgCore.registerAction("instinto.generateHook", () => {
    calls += 1;
    return { success: true, data: { category: "letras" } };
  });

  try {
    const result = await executeVoiceAction({ type: "INSTINTO_HOOK" });
    assert.equal(hbgCore.getModule(), "instinto");
    assert.match(result, /hook en el borrador/i);
    assert.equal(calls, 1);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("global voice executor confirms standby without disabling the wake-word detector", async () => {
  const result = await executeVoiceAction({ type: "SHUTDOWN_VOICE" });
  assert.match(result, /entro en espera/i);
  assert.match(result, /Oye HBG/i);
  assert.equal(hbgCore.getModule(), "universo");
});

test("global voice executor refuses development operations in use mode", async () => {
  hbgCore.setModule("universo");
  const result = await executeVoiceAction({ type: "BLOCKED_DEVELOPMENT" });
  assert.match(result, /sesión de desarrollo autorizada/i);
  assert.equal(hbgCore.getModule(), "universo");
});

test("voice shuffle and repeat commands dispatch to the registered VIBRA actions", async () => {
  const received = [];
  const removeShuffle = hbgCore.registerAction("music.shuffle", (payload) => {
    received.push({ action: "shuffle", payload });
    return { success: true };
  });
  const removeRepeat = hbgCore.registerAction("music.repeat", (payload) => {
    received.push({ action: "repeat", payload });
    return { success: true };
  });

  try {
    assert.match(
      await executeVoiceAction({ type: "SET_SHUFFLE", value: true }),
      /aleatorio activado/i,
    );
    assert.match(
      await executeVoiceAction({ type: "SET_REPEAT", value: true }),
      /repetición activada/i,
    );
    assert.deepEqual(received, [
      { action: "shuffle", payload: { enabled: true } },
      { action: "repeat", payload: { mode: "all" } },
    ]);
  } finally {
    removeShuffle();
    removeRepeat();
  }
});


test("voice track search activates VIBRA and plays the exact verified track ID", async () => {
  hbgCore.setModule("universo");
  const calls = [];
  let removeSearch;
  let removePlay;
  const unsubscribe = hbgCore.subscribe((module) => {
    if (module !== "vibra" || removeSearch) return;
    removeSearch = hbgCore.registerAction("music.search", (payload) => {
      calls.push({ action: "search", payload });
      return {
        success: true,
        data: { results: [{ id: "voice-track-42", title: "Coincidence" }] },
      };
    });
    removePlay = hbgCore.registerAction("music.playTrack", (payload) => {
      calls.push({ action: "play", payload });
      return {
        success: payload?.id === "voice-track-42",
        data: { track: { title: "Coincidence" } },
      };
    });
  });

  try {
    const response = await executeVoiceAction({
      type: "PLAY_TRACK",
      query: "Coincidence",
    });
    assert.equal(hbgCore.getModule(), "vibra");
    assert.match(response, /Reproduciendo Coincidence/i);
    assert.deepEqual(calls, [
      { action: "search", payload: { query: "Coincidence" } },
      { action: "play", payload: { id: "voice-track-42" } },
    ]);
  } finally {
    unsubscribe();
    removeSearch?.();
    removePlay?.();
    hbgCore.setModule("universo");
  }
});

test("voice track search asks for clarification instead of playing an ambiguous first result", async () => {
  const calls = [];
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: true,
    data: {
      results: [
        { id: "track-live", title: "Coincidence Live" },
        { id: "track-remix", title: "Coincidence Remix" },
      ],
    },
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", (payload) => {
    calls.push(payload);
    return { success: true };
  });

  try {
    const response = await executeVoiceAction({
      type: "PLAY_TRACK",
      query: "Coincidence",
    });
    assert.match(response, /varias coincidencias/i);
    assert.deepEqual(calls, []);
  } finally {
    removeSearch();
    removePlay();
  }
});


test("relative voice volume commands read VIBRA's live level and clamp safely", async () => {
  const previous = hbgCore.getContext("music.volume");
  let liveVolume = 45;
  const received = [];
  hbgCore.setContext("music.volume", undefined);
  const unregister = hbgCore.registerAction("music.volume", (payload) => {
    received.push(payload);
    if (payload && Object.prototype.hasOwnProperty.call(payload, "volume")) {
      liveVolume = payload.volume;
      return { success: true, data: { volume: liveVolume } };
    }
    return { success: true, data: { volume: liveVolume } };
  });

  try {
    assert.match(await executeVoiceAction({ type: "ADJUST_VOLUME", delta: -5 }), /40%/);
    assert.equal(hbgCore.getContext("music.volume"), 40);
    assert.match(await executeVoiceAction({ type: "ADJUST_VOLUME", delta: 20 }), /60%/);
    assert.equal(hbgCore.getContext("music.volume"), 60);
    liveVolume = 98;
    assert.match(await executeVoiceAction({ type: "ADJUST_VOLUME", delta: 20 }), /100%/);
    assert.deepEqual(received, [{}, { volume: 40 }, {}, { volume: 60 }, {}, { volume: 100 }]);
  } finally {
    unregister();
    hbgCore.setContext("music.volume", typeof previous === "number" ? previous : undefined);
  }
});


test("unknown voice requests receive contextual clarification instead of a generic error", async () => {
  const audio = await executeVoiceAction({ type: "UNKNOWN", raw: "bájale al sonido" });
  assert.match(audio, /subirlo, bajarlo o dejarlo en un nivel concreto/i);

  const navigation = await executeVoiceAction({ type: "UNKNOWN", raw: "abre una aplicación" });
  assert.match(navigation, /UNIVERSO, INSTINTO, VIBRA, AUTO DJ, PERFIL, ADN DIGITAL o QR RESTAURANT/i);
});

test("voice PLAY dispatches the same VIBRA action as the visible player control", async () => {
  hbgCore.setModule("universo");
  let calls = 0;
  const unregister = hbgCore.registerAction("music.play", () => {
    calls += 1;
    return { success: true };
  });
  try {
    assert.equal(await executeVoiceAction({ type: "PLAY" }), "Reproduciendo.");
    assert.equal(calls, 1);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("voice play always asks VIBRA to resume even when the cached context says playing", async () => {
  const previous = hbgCore.getContext("music.isPlaying");
  let calls = 0;
  hbgCore.setContext("music.isPlaying", true);
  const unregister = hbgCore.registerAction("music.play", () => {
    calls += 1;
    return { success: true };
  });
  try {
    assert.equal(await executeVoiceAction({ type: "RESUME" }), "Reproduciendo.");
    assert.equal(calls, 1);
  } finally {
    unregister();
    hbgCore.setContext("music.isPlaying", previous);
  }
});

test("voice pause always dispatches explicit pause intent even when cached context says paused", async () => {
  const previous = hbgCore.getContext("music.isPlaying");
  let calls = 0;
  hbgCore.setContext("music.isPlaying", false);
  const unregister = hbgCore.registerAction("music.pause", () => {
    calls += 1;
    return { success: true };
  });
  try {
    assert.equal(await executeVoiceAction({ type: "PAUSE" }), "Pausado.");
    assert.equal(calls, 1);
  } finally {
    unregister();
    hbgCore.setContext("music.isPlaying", previous);
  }
});

test("voice track search does not autoplay a result whose title does not exactly match", async () => {
  const calls = [];
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: true,
    data: { results: [{ id: "wrong-track", title: "A different song" }] },
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", (payload) => {
    calls.push(payload);
    return { success: true };
  });

  try {
    const response = await executeVoiceAction({
      type: "PLAY_TRACK",
      query: "Coincidence",
    });
    assert.match(response, /Encontré varias coincidencias|Encontré varias versiones/i);
    assert.deepEqual(calls, []);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("voice track search reports provider failure instead of claiming no match", async () => {
  let playCalls = 0;
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: false,
    error: "VIBRA no está disponible.",
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", () => {
    playCalls += 1;
    return { success: true };
  });

  try {
    assert.equal(
      await executeVoiceAction({ type: "PLAY_TRACK", query: "Coincidence" }),
      "VIBRA no está disponible.",
    );
    assert.equal(playCalls, 0);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("relative voice volume refuses stale cached values when VIBRA cannot report live volume", async () => {
  const previous = hbgCore.getContext("music.volume");
  const calls = [];
  hbgCore.setContext("music.volume", 45);
  const unregister = hbgCore.registerAction("music.volume", (payload) => {
    calls.push(payload);
    return { success: false, error: "No se pudo consultar el volumen de VIBRA." };
  });

  try {
    assert.equal(
      await executeVoiceAction({ type: "ADJUST_VOLUME", delta: -5 }),
      "No se pudo consultar el volumen de VIBRA.",
    );
    assert.deepEqual(calls, [{}]);
    assert.equal(hbgCore.getContext("music.volume"), 45);
  } finally {
    unregister();
    hbgCore.setContext("music.volume", typeof previous === "number" ? previous : undefined);
  }
});


test("global voice executor explains fully disabling wake listening", async () => {
  const result = await executeVoiceAction({ type: "DISABLE_VOICE_WAKE" });
  assert.match(result, /escucha permanente no está activa en el navegador|Manos Libres quedó desactivado/i);
});


test("free-music voice search opens the unified discovery view and asks for a style when unspecified", async () => {
  hbgCore.setModule("universo");
  const received = [];
  let removeSearch;
  const unsubscribe = hbgCore.subscribe((module) => {
    if (module !== "vibra" || removeSearch) return;
    removeSearch = hbgCore.registerAction("music.search", (payload) => {
      received.push(payload);
      return { success: true, data: { count: 0, results: [] } };
    });
  });
  try {
    const response = await executeVoiceAction({ type: "SEARCH_FREE_MUSIC" });
    assert.match(response, /qué tipo de música gratuita/i);
    assert.equal(hbgCore.getModule(), "vibra");
    assert.deepEqual(received, [{ query: "" }]);
  } finally {
    unsubscribe();
    removeSearch?.();
    hbgCore.setModule("universo");
  }
});

test("named music discovery presents choices instead of autoplaying", async () => {
  hbgCore.setModule("universo");
  let removeSearch;
  const unsubscribe = hbgCore.subscribe((module) => {
    if (module !== "vibra" || removeSearch) return;
    removeSearch = hbgCore.registerAction("music.search", (payload) => ({
      success: true,
      data: { count: 2, results: [{ title: payload.query }, { title: payload.query }] },
    }));
  });
  try {
    const response = await executeVoiceAction({ type: "SEARCH_MUSIC", query: "Despacito" });
    assert.match(response, /2 coincidencias/i);
    assert.match(response, /te las muestro en VIBRA/i);
  } finally {
    unsubscribe();
    removeSearch?.();
    hbgCore.setModule("universo");
  }
});


test("voice direction explains when music came from free catalogs", async () => {
  const unregister = hbgCore.registerAction("music.direct", () => ({
    success: true,
    data: { goal: "dance", trackCount: 8, source: "free-catalog" },
  }));
  try {
    const response = await executeVoiceAction({ type: "SET_DIRECTION", text: "pon música para bailar" });
    assert.match(response, /8 canciones.*catálogos gratuitos/i);
  } finally {
    unregister();
  }
});


test("device music scan waits for permission and reports completion", async () => {
  const unregister = hbgCore.registerAction("music.scanLibrary", async () => ({
    success: true,
    data: { status: "completed", imported: 18, alreadyRegistered: 4, exactDuplicates: 2, failed: 1, total: 22 },
  }));
  try {
    const response = await executeVoiceAction({ type: "SCAN_MUSIC_LIBRARY" });
    assert.match(response, /Listo\. Música escaneada/);
    assert.match(response, /18 canciones nuevas añadidas/);
    assert.match(response, /¿Quieres reproducir o activar Auto DJ/);
  } finally {
    unregister();
  }
});

test("device music scan with an empty library transitions to free music discovery", async () => {
  const calls = [];
  const unregisterScan = hbgCore.registerAction("music.scanLibrary", async () => ({
    success: true,
    data: { status: "completed", imported: 0, alreadyRegistered: 0, exactDuplicates: 0, failed: 0, total: 0 },
  }));
  const unregisterSearch = hbgCore.registerAction("music.search", async (payload) => {
    calls.push(payload);
    return { success: true, data: { count: 0, results: [] } };
  });
  try {
    const response = await executeVoiceAction({ type: "SCAN_MUSIC_LIBRARY" });
    assert.match(response, /No encontré música en tu dispositivo/);
    assert.deepEqual(calls, [{ query: "" }]);
  } finally {
    unregisterSearch();
    unregisterScan();
  }
});
