import assert from "node:assert/strict";
import test from "node:test";
import {
  getVoiceActionTargetName,
  mapVoiceActionToHBGRequest,
} from "./voiceActionContract.ts";

test("LINGUA playback and control intents share one canonical HBG action mapping", () => {
  const cases = [
    [{ type: "PLAY" }, { name: "music.play" }],
    [{ type: "RESUME" }, { name: "music.play" }],
    [{ type: "PAUSE" }, { name: "music.pause" }],
    [{ type: "STOP" }, { name: "music.pause" }],
    [{ type: "NEXT" }, { name: "music.next" }],
    [{ type: "PREVIOUS" }, { name: "music.previous" }],
    [{ type: "SET_SHUFFLE", value: true }, { name: "music.shuffle", payload: { enabled: true } }],
    [{ type: "SET_REPEAT", value: false }, { name: "music.repeat", payload: { mode: "off" } }],
    [{ type: "SET_MOOD", mood: "chill" }, { name: "music.mood", payload: { mode: "chill" } }],
    [{ type: "SET_DIRECTION", text: "jazz suave" }, { name: "music.direct", payload: { text: "jazz suave" } }],
    [{ type: "SET_AUTO_DJ", enabled: true }, { name: "music.autoDj", payload: { enabled: true } }],
    [{ type: "SET_PARTY", enabled: false }, { name: "music.party", payload: { enabled: false } }],
    [{ type: "SET_VOLUME", volume: 55 }, { name: "music.volume", payload: { volume: 55 } }],
  ];
  for (const [intent, expected] of cases) {
    assert.deepEqual(mapVoiceActionToHBGRequest(intent), expected, intent.type);
    assert.equal(getVoiceActionTargetName(intent), expected.name);
  }
});

test("playlist intents share one canonical action and preserve their operation", () => {
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "PLAYLIST_CREATE", name: "Favoritas", query: "rock" }),
    { name: "music.playlist", payload: { mode: "create", name: "Favoritas", query: "rock" } },
  );
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "PLAYLIST_ADD", name: "Favoritas" }),
    { name: "music.playlist", payload: { mode: "add", name: "Favoritas" } },
  );
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "PLAYLIST_REMOVE", name: "Favoritas" }),
    { name: "music.playlist", payload: { mode: "remove", name: "Favoritas" } },
  );
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "PLAYLIST_PLAY", name: "Favoritas" }),
    { name: "music.playlist", payload: { mode: "play", name: "Favoritas" } },
  );
});

test("search, verified-track lookup and local-library scan map to their explicit actions", () => {
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "SEARCH_MUSIC", query: "Queen" }),
    { name: "music.search", payload: { query: "Queen" } },
  );
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "PLAY_TRACK", query: "Queen" }),
    { name: "music.search", payload: { query: "Queen" } },
  );
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "SEARCH_FREE_MUSIC" }),
    { name: "music.search", payload: { query: "" } },
  );
  assert.deepEqual(
    mapVoiceActionToHBGRequest({ type: "SCAN_MUSIC_LIBRARY" }),
    { name: "music.scanLibrary" },
  );
});

test("non-dispatch intents stay outside the action contract", () => {
  for (const intent of [
    { type: "NOW_PLAYING" },
    { type: "WHY_TRACK" },
    { type: "NAVIGATE", module: "instinto" },
    { type: "BLOCKED_DEVELOPMENT" },
    { type: "UNKNOWN", raw: "haz algo" },
  ]) {
    assert.equal(mapVoiceActionToHBGRequest(intent), null, intent.type);
  }
  assert.equal(getVoiceActionTargetName({ type: "NOW_PLAYING" }), "music.currentTrack");
  assert.equal(getVoiceActionTargetName({ type: "BLOCKED_DEVELOPMENT" }), undefined);
});
