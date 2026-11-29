import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInstintoSongPrompt,
  generateInstintoLocalSongScaffold,
  isCompleteInstintoSong,
  parseInstintoSongSections,
} from "./instintoSongwriter.ts";

test("songwriter prompt validates bounded input and starts with narrative lyrics", () => {
  assert.throws(() => buildInstintoSongPrompt({ concept: "corto" }), /al menos 8/);
  const prompt = buildInstintoSongPrompt({
    title: "Volver",
    concept: "Una persona reconstruye su vida después de una caída",
    genre: "pop rock",
  });
  assert.match(prompt, /NO escribas una introducción separada/);
  assert.ok(prompt.includes("cinco líneas completas en [VERSO 1]"));
  assert.match(prompt, /50 a 70 palabras/);
  assert.match(prompt, /No imites la voz/);
  assert.match(prompt, /H\.\.\. B\.\.\. G\.\.\./);
  assert.match(prompt, /pop rock/);
  assert.match(prompt, /IDEA_USUARIO/);
});

test("songwriter parser folds an explicit INTRO into the first verse", () => {
  const sections = parseInstintoSongSections("[INTRO]\nLa calle despierta\n[VERSO 1]\nCamino sin mirar atrás\n[CORO]\nVoy a comenzar");
  assert.deepEqual(sections.map((section) => section.type), ["verso", "coro"]);
  assert.match(sections[0].content, /La calle despierta/);
  assert.match(sections[0].content, /Camino sin mirar atrás/);
});

test("songwriter parser preserves distinct verse boundaries", () => {
  const sections = parseInstintoSongSections("[VERSO 1]\nPrimera parte\n[CORO]\nEstribillo\n[VERSO 2]\nSegunda parte\n[PUENTE]\nCambio\n[CORO FINAL]\nCierre");
  assert.deepEqual(sections.map((section) => section.type), ["verso", "coro", "verso", "puente", "coro"]);
  assert.match(sections[2].content, /Segunda parte/);
});

test("songwriter parser handles plain text and rejects empty output", () => {
  assert.equal(parseInstintoSongSections("Una canción sin encabezados.")[0].type, "verso");
  assert.throws(() => parseInstintoSongSections("  "), /vacía/);
});

test("offline composer creates a short editable song with five verse lines and five chorus lines", () => {
  const sections = generateInstintoLocalSongScaffold({
    title: "Volver a empezar",
    concept: "una persona supera una caída y recupera la confianza",
    genre: "balada",
  });
  assert.deepEqual(sections.map((section) => section.type), ["verso", "coro"]);
  assert.equal(sections[0].content.split("\n").filter(Boolean).length, 5);
  assert.equal(sections[1].content.split("\n").filter(Boolean).length, 5);
  assert.ok(isCompleteInstintoSong(sections));
  assert.ok(sections[0].content.includes("confianza"));
  assert.ok(sections[1].content.includes("H... B... G..."));
});

test("songwriter rejects remote output that is too short or lacks the requested section structure", () => {
  assert.equal(isCompleteInstintoSong(parseInstintoSongSections("[VERSO 1]\nUna frase\n[CORO]\nOtra frase")), false);
  const complete = generateInstintoLocalSongScaffold({
    concept: "una historia de sueños y esperanza",
    genre: "pop",
  });
  assert.equal(isCompleteInstintoSong(complete), true);
  assert.equal(isCompleteInstintoSong([...complete, { id: "extra", type: "puente", content: "Una sección adicional." }]), false);
});

test("offline composer changes its composition according to the concept and genre", () => {
  const first = generateInstintoLocalSongScaffold({
    concept: "una historia de amor que vuelve a florecer",
    genre: "pop",
  });
  const second = generateInstintoLocalSongScaffold({
    concept: "una fiesta con amigos hasta el amanecer",
    genre: "rap urbano",
  });
  assert.notEqual(first[0].content, second[0].content);
  assert.notEqual(first[1].content, second[1].content);
});

test("offline composer rejects concepts that are too short", () => {
  assert.throws(() => generateInstintoLocalSongScaffold({ concept: "breve" }), /al menos 8/);
});
