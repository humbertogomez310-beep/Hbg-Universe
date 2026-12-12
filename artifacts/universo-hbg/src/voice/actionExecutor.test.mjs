import assert from "node:assert/strict";
import test from "node:test";
import { hbgCore, HBG_CORE_EVENTS } from "../core/hbgCore.ts";
import { executeVoiceAction } from "./actionExecutor.ts";
import { registerInstintoActions } from "../modules/instintoActions.ts";
import { interpretUtterance } from "./lingua.ts";
import { parseIntent } from "./intentParser.ts";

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
  assert.match(navigation, /UNIVERSO, INSTINTO o VIBRA/i);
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

test("voice track search refuses a single result whose title does not exactly match", async () => {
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
    assert.match(response, /título exacto/i);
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


test("voice STOP dispatches the distinct stop action instead of pausing", async () => {
  const calls = [];
  const unregister = hbgCore.registerAction("music.stop", (payload) => {
    calls.push(payload);
    return { success: true };
  });
  try {
    assert.match(await executeVoiceAction({ type: "STOP" }), /Reproducción detenida/i);
    assert.deepEqual(calls, [{}]);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("voice CANCEL dispatches only the mounted VIBRA cancellation action", async () => {
  let calls = 0;
  const unregister = hbgCore.registerAction("music.cancel", () => {
    calls += 1;
    return { success: true };
  });
  try {
    assert.match(await executeVoiceAction({ type: "CANCEL" }), /Operación musical cancelada/i);
    assert.equal(calls, 1);
  } finally {
    unregister();
  }
});


test("voice DJ-session request travels through LINGUA, HBG Core and the Music Director action", async () => {
  const calls = [];
  const unregister = hbgCore.registerAction("music.direct", (payload) => {
    calls.push(payload);
    return { success: true, data: { goal: "", autoDj: true, trackCount: 4 } };
  });
  try {
    const action = parseIntent("Inicia una sesión de DJ");
    assert.deepEqual(action, { type: "SET_DIRECTION", text: "Inicia una sesión de DJ" });
    const response = await executeVoiceAction(action);
    assert.match(response, /4 canciones/i);
    assert.deepEqual(calls, [{ text: "Inicia una sesión de DJ" }]);
  } finally {
    unregister();
  }
});


test("voice track playback is coordinated as one HBG Core workflow", async () => {
  const lifecycle = [];
  const unsubscribeRequested = hbgCore.subscribeEvent(HBG_CORE_EVENTS.WORKFLOW_REQUESTED, (event) => lifecycle.push(event));
  const unsubscribeSucceeded = hbgCore.subscribeEvent(HBG_CORE_EVENTS.WORKFLOW_SUCCEEDED, (event) => lifecycle.push(event));
  const removeSearch = hbgCore.registerAction("music.search", () => ({
    success: true,
    data: { results: [{ id: "workflow-track", title: "Exact Match" }] },
  }));
  const removePlay = hbgCore.registerAction("music.playTrack", (payload) => ({
    success: payload?.id === "workflow-track",
    data: { track: { title: "Exact Match" } },
  }));

  try {
    const response = await executeVoiceAction({ type: "PLAY_TRACK", query: "Exact Match" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.match(response, /Reproduciendo Exact Match/i);
    assert.equal(lifecycle.length, 2);
    assert.equal(lifecycle[0].payload.stepCount, 2);
    assert.equal(lifecycle[1].payload.completedSteps, 2);
  } finally {
    unsubscribeRequested();
    unsubscribeSucceeded();
    removeSearch();
    removePlay();
    hbgCore.setModule("universo");
  }
});


test("HBG-08 production handlers: LINGUA ideas and hooks dispatch through the real INSTINTO registrations", async () => {
  const state = { content: "", category: "", view: "", events: [] };
  const unregister = registerInstintoActions({
    registerAction: (name, handler) => hbgCore.registerAction(name, handler),
    publishEvent: (event, payload) => state.events.push({ event, payload }),
    mood: "focused",
    setNewContent: (content) => { state.content = content; },
    setNewCategory: (category) => { state.category = category; },
    setView: (view) => { state.view = view; },
    setNewLyricTitle: () => {},
    generateSong: async () => ({ success: false, error: "not used in this test" }),
  });

  try {
    const idea = interpretUtterance("Oye HBG, genera una idea sobre mi próximo proyecto");
    assert.equal(idea.action.type, "INSTINTO_IDEA");
    assert.match(await executeVoiceAction(idea.action), /idea en el borrador/i);
    assert.equal(state.category, "ideas");
    assert.equal(state.view, "bloc");
    assert.ok(state.content.length > 0);
    assert.match(state.content.toLowerCase(), /próximo/);
    assert.match(state.content.toLowerCase(), /proyecto/);

    const hook = interpretUtterance("Oye INSTINTO, prepara un coro");
    assert.equal(hook.action.type, "INSTINTO_HOOK");
    assert.match(await executeVoiceAction(hook.action), /hook en el borrador/i);
    assert.equal(state.category, "letras");
    assert.equal(state.view, "bloc");
    assert.ok(state.content.length > 0);
    assert.deepEqual(state.events.map((entry) => entry.event), [
      "instinto.idea_generated",
      "instinto.rhyme_generated",
    ]);
    assert.equal(hbgCore.getModule(), "instinto");
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});

test("HBG-08 production song handler forwards the original concept to the module generation workflow", async () => {
  const requests = [];
  const unregister = registerInstintoActions({
    registerAction: (name, handler) => hbgCore.registerAction(name, handler),
    publishEvent: () => {},
    mood: "focused",
    setNewContent: () => {},
    setNewCategory: () => {},
    setView: () => {},
    setNewLyricTitle: () => {},
    generateSong: async (request) => {
      requests.push(request);
      return {
        success: true,
        data: {
          title: request.title,
          saved: true,
          generatedWithAI: false,
          message: "Borrador guardado en INSTINTO.",
        },
      };
    },
  });

  try {
    const interpretation = interpretUtterance("Oye HBG, crea una canción sobre volver a empezar después de una caída");
    assert.equal(interpretation.action.type, "CREATE_SONG");
    const response = await executeVoiceAction(interpretation.action);
    assert.match(response, /Borrador guardado en INSTINTO/i);
    assert.equal(requests.length, 1);
    assert.deepEqual({
      title: requests[0].title,
      concept: requests[0].concept,
      genre: requests[0].genre,
    }, {
      title: "Nueva canción",
      concept: "volver a empezar después de una caída",
      genre: "pop",
    });
    assert.ok(requests[0].signal instanceof AbortSignal);
  } finally {
    unregister();
    hbgCore.setModule("universo");
  }
});
