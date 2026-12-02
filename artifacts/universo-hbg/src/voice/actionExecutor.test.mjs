import assert from "node:assert/strict";
import test from "node:test";
import { hbgCore } from "../core/hbgCore.ts";
import { executeVoiceAction } from "./actionExecutor.ts";

test("global voice executor navigates to public modules", async () => {
  const result = await executeVoiceAction({ type: "NAVIGATE", module: "instinto" });
  assert.equal(hbgCore.getModule(), "instinto");
  assert.match(result, /INSTINTO/i);
  hbgCore.setModule("universo");
});

test("global voice executor explains capabilities and module information", async () => {
  const capabilities = await executeVoiceAction({ type: "CAPABILITIES" });
  assert.match(capabilities, /INSTINTO/);
  assert.match(capabilities, /VIBRA/);

  const info = await executeVoiceAction({ type: "APP_INFO", module: "vibra" });
  assert.match(info, /VIBRA/i);
});

test("global voice executor opens INSTINTO without claiming it created a lyric", async () => {
  const result = await executeVoiceAction({ type: "CREATE_SONG", title: "La Voz del Lobo" });
  assert.equal(hbgCore.getModule(), "instinto");
  assert.match(result, /todavía no se ha creado/i);
  hbgCore.setModule("universo");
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
    assert.match(response, /coincidencia exacta y única/i);
    assert.deepEqual(calls, []);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("voice playback refuses a single search result whose title does not exactly match", async () => {
  let playCalls = 0;
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: true,
    data: { results: [{ id: "wrong-track", title: "A Different Song" }] },
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", () => {
    playCalls += 1;
    return { success: true };
  });
  try {
    const response = await executeVoiceAction({ type: "PLAY_TRACK", query: "Requested Song" });
    assert.match(response, /coincidencia exacta y única/i);
    assert.equal(playCalls, 0);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("voice playback propagates provider search failures instead of reporting no match", async () => {
  let playCalls = 0;
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: false,
    error: "El proveedor de búsqueda no está disponible.",
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", () => {
    playCalls += 1;
    return { success: true };
  });
  try {
    const response = await executeVoiceAction({ type: "PLAY_TRACK", query: "Requested Song" });
    assert.match(response, /proveedor de búsqueda no está disponible/i);
    assert.equal(playCalls, 0);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("voice playback rejects malformed provider result payloads", async () => {
  let playCalls = 0;
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: true,
    data: { results: "not-an-array" },
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", () => {
    playCalls += 1;
    return { success: true };
  });
  try {
    const response = await executeVoiceAction({ type: "PLAY_TRACK", query: "Requested Song" });
    assert.match(response, /respuesta de búsqueda no válida/i);
    assert.equal(playCalls, 0);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("voice playback refuses duplicate exact-title results", async () => {
  let playCalls = 0;
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: true,
    data: {
      results: [
        { id: "song-one", title: "Coincidence" },
        { id: "song-two", title: "Coincidence" },
      ],
    },
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", () => {
    playCalls += 1;
    return { success: true };
  });
  try {
    const response = await executeVoiceAction({ type: "PLAY_TRACK", query: "Coincidence" });
    assert.match(response, /coincidencia exacta y única/i);
    assert.equal(playCalls, 0);
  } finally {
    removeSearch();
    removePlay();
  }
});

test("relative voice volume reads live VIBRA state before applying a bounded change", async () => {
  let currentVolume = 40;
  const calls = [];
  const removeVolume = hbgCore.registerAction("music.volume", (payload) => {
    if (payload?.volume === undefined) {
      calls.push("read");
      return { success: true, data: { volume: currentVolume } };
    }
    currentVolume = payload.volume;
    calls.push(currentVolume);
    return { success: true, data: { volume: currentVolume } };
  });
  try {
    const response = await executeVoiceAction({ type: "ADJUST_VOLUME", delta: 15 });
    assert.equal(currentVolume, 55);
    assert.deepEqual(calls, ["read", 55]);
    assert.match(response, /55%/);
    assert.equal(hbgCore.getContext("music.volume"), 55);
  } finally {
    removeVolume();
  }
});

test("relative voice volume refuses to change when live volume is unavailable or stale-shaped", async () => {
  let writes = 0;
  const removeVolume = hbgCore.registerAction("music.volume", (payload) => {
    if (payload?.volume === undefined) return { success: true, data: { volume: "40" } };
    writes += 1;
    return { success: true };
  });
  try {
    const response = await executeVoiceAction({ type: "ADJUST_VOLUME", delta: 10 });
    assert.match(response, /no pude confirmar el volumen actual/i);
    assert.equal(writes, 0);
  } finally {
    removeVolume();
  }
});

test("relative voice volume propagates a live-read failure without writing", async () => {
  let writes = 0;
  const removeVolume = hbgCore.registerAction("music.volume", (payload) => {
    if (payload?.volume === undefined) return { success: false, error: "No se pudo leer el volumen." };
    writes += 1;
    return { success: true };
  });
  try {
    const response = await executeVoiceAction({ type: "ADJUST_VOLUME", delta: -10 });
    assert.match(response, /no se pudo leer el volumen/i);
    assert.equal(writes, 0);
  } finally {
    removeVolume();
  }
});
