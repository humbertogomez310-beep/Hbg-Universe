import assert from "node:assert/strict";
import test from "node:test";
import { VOICE_COMMAND_CATALOG } from "./voiceCommandCatalog.ts";

test("voice command catalog has separate groups for Universe, VIBRA and INSTINTO", () => {
  assert.deepEqual(VOICE_COMMAND_CATALOG.map((group) => group.id), ["general", "vibra", "instinto"]);
});

test("voice command catalog examples are non-empty and displayable", () => {
  for (const group of VOICE_COMMAND_CATALOG) {
    assert.ok(group.label.trim());
    assert.ok(group.description.trim());
    assert.ok(group.commands.length > 0);
    for (const command of group.commands) {
      assert.ok(command.label.trim());
      assert.ok(command.phrases.length > 0);
      assert.ok(command.phrases.every((phrase) => phrase.trim().length > 0));
    }
  }
});

test("VIBRA catalog includes the natural pause phrases that must be understood", () => {
  const vibra = VOICE_COMMAND_CATALOG.find((group) => group.id === "vibra");
  const pause = vibra?.commands.find((command) => command.label === "Pausar");
  assert.deepEqual(pause?.phrases, ["Pausa", "Páusalo", "Pon pausa", "Ponlo en pausa", "Detén la música"]);
});

test("VIBRA catalog advertises everyday playback phrases", () => {
  const vibra = VOICE_COMMAND_CATALOG.find((group) => group.id === "vibra");
  const playback = vibra?.commands.find((command) => command.label === "Reproducir");
  for (const phrase of ["Pon música", "Ponme algo de música", "Quiero escuchar música", "Me puedes poner música"]) {
    assert.ok(playback?.phrases.includes(phrase), `Missing playback example: ${phrase}`);
  }
});

test("VIBRA catalog playlist and party examples map to supported actions", async () => {
  const { parseIntent } = await import("./lingua.ts");
  assert.deepEqual(parseIntent("Crea playlist rock"), {
    type: "PLAYLIST_CREATE",
    name: "rock",
    query: "rock",
  });
  assert.deepEqual(parseIntent("Reproduce mi playlist favoritos"), {
    type: "PLAYLIST_PLAY",
    name: "favoritos",
  });
  assert.deepEqual(parseIntent("Activa modo fiesta PRO"), {
    type: "SET_PARTY",
    enabled: true,
  });
});


test("regional Mexican music requests are advertised and classified as style directions", async () => {
  const vibra = VOICE_COMMAND_CATALOG.find((group) => group.id === "vibra");
  const direction = vibra?.commands.find((command) => command.label === "Dirección musical");
  for (const phrase of ["Ponme corridos", "Pon corridos tumbados", "Pon regional mexicano"]) {
    assert.ok(direction?.phrases.includes(phrase));
  }
  const { parseIntent } = await import("./lingua.ts");
  assert.deepEqual(parseIntent("Ponme corridos"), { type: "SET_DIRECTION", text: "Ponme corridos" });
  assert.deepEqual(parseIntent("Pon corridos tumbados"), { type: "SET_DIRECTION", text: "Pon corridos tumbados" });
});


test("HBG wake examples require an explicit agreed prefix and never use HBG alone", () => {
  const general = VOICE_COMMAND_CATALOG.find((group) => group.id === "general");
  const wake = general?.commands.find((command) => command.label === "Despertar y abrir una aplicación");
  assert.ok(wake?.phrases.includes("Oye HBG"));
  assert.ok(wake?.phrases.includes("Hey HBG"));
  assert.ok(wake?.phrases.includes("Hola HBG"));
  assert.ok(wake?.phrases.includes("OK HBG"));
  assert.ok(!wake?.phrases.includes("HBG"));
  assert.ok(!wake?.phrases.some((phrase) => /^HBG[, ]/i.test(phrase)));
});


test("global voice catalog advertises navigation to all public HBG modules", async () => {
  const general = VOICE_COMMAND_CATALOG.find((group) => group.id === "general");
  const navigation = general?.commands.find((command) => command.label === "Despertar y abrir una aplicación");
  for (const phrase of ["Oye HBG, abre AUTO DJ", "Oye HBG, abre PERFIL", "Oye HBG, abre ADN DIGITAL", "Oye HBG, abre QR RESTAURANT"]) {
    assert.ok(navigation?.phrases.includes(phrase));
  }
  const { parseIntent } = await import("./lingua.ts");
  assert.deepEqual(parseIntent("Oye HBG, abre AUTO DJ"), { type: "NAVIGATE", module: "autodj" });
  assert.deepEqual(parseIntent("Oye HBG, abre PERFIL"), { type: "NAVIGATE", module: "profile" });
  assert.deepEqual(parseIntent("Oye HBG, abre ADN DIGITAL"), { type: "NAVIGATE", module: "dna" });
  assert.deepEqual(parseIntent("Oye HBG, abre QR RESTAURANT"), { type: "NAVIGATE", module: "restaurant" });
});
