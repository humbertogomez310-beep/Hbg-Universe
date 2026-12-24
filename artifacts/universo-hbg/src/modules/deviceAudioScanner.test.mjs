import test from "node:test";
import assert from "node:assert/strict";
import { hasAudioDirectoryPicker, isSupportedDeviceAudioFile, pickAudioDirectory } from "./deviceAudioScanner.ts";

test("device directory scanner accepts supported audio extensions case-insensitively", () => {
  for (const name of ["song.mp3", "track.WAV", "audio.flac", "voice.m4a", "sample.ogg", "clip.aac"]) {
    assert.equal(isSupportedDeviceAudioFile({ name }), true, name);
  }
});

test("Chrome folder picker recursively returns only supported audio and requires explicit folder selection", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const audioFile = { name: "Artist - Song.MP3", type: "audio/mpeg", size: 10 };
  let pickerOptions;
  const album = {
    kind: "directory",
    name: "Album",
    async *values() {
      yield { kind: "file", name: audioFile.name, getFile: async () => audioFile };
      yield { kind: "file", name: "cover.jpg", getFile: async () => ({ name: "cover.jpg" }) };
    },
  };
  const root = {
    kind: "directory",
    name: "Music",
    async *values() { yield album; },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      async showDirectoryPicker(options) {
        pickerOptions = options;
        return root;
      },
    },
  });

  try {
    assert.equal(hasAudioDirectoryPicker(), true);
    assert.deepEqual(await pickAudioDirectory(), [audioFile]);
    assert.deepEqual(pickerOptions, { id: "vibra-audio-library", mode: "read" });
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  }
});

test("device directory scanner gracefully falls back when Chrome's picker API is unavailable", async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  try {
    assert.equal(hasAudioDirectoryPicker(), false);
    assert.equal(await pickAudioDirectory(), null);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  }
});

test("device directory scanner excludes images, video, and unknown files", () => {
  for (const name of ["cover.jpg", "photo.png", "movie.mp4", "document.pdf", "no-extension"]) {
    assert.equal(isSupportedDeviceAudioFile({ name }), false, name);
  }
});
