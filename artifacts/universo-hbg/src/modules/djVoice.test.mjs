import assert from "node:assert/strict";
import test from "node:test";
import { buildDjAnnouncementPrompt, canStartDjAnnouncement, cleanGeneratedDjAnnouncement, createDjAnnouncement } from "./djVoice.ts";

test("high-energy DJ announcement includes the local track and artist", () => {
  const message = createDjAnnouncement({ title: "Noche Viva", artist: "Artista Local" }, "up", 0);
  assert.equal(
    message,
    "¡Seguimos con toda la energía! Ahora suena Noche Viva, de Artista Local. ¡Que no pare la fiesta!",
  );
});

test("steady announcements rotate deterministically without external services", () => {
  const first = createDjAnnouncement({ title: "Tema", artist: "Grupo" }, "steady", 0);
  const second = createDjAnnouncement({ title: "Tema", artist: "Grupo" }, "steady", 1);
  assert.ok(first);
  assert.ok(second);
  assert.notEqual(first, second);
});

test("announcement rejects an empty title and safely bounds imported metadata", () => {
  assert.equal(createDjAnnouncement({ title: "   ", artist: "Grupo" }, "up"), null);
  const message = createDjAnnouncement({ title: "  Tema\n".repeat(40), artist: "" }, "steady");
  assert.ok(message);
  assert.ok(message.length < 220);
  assert.ok(!message.includes("\n"));
  assert.ok(message.includes("un gran artista"));
});


test("DJ announcements never preempt another system speech utterance", () => {
  assert.equal(canStartDjAnnouncement(true, false), false);
  assert.equal(canStartDjAnnouncement(false, true), false);
  assert.equal(canStartDjAnnouncement(false, false), true);
});

test("contextual AutoDJ prompt includes current/next track, direction and recent lines", () => {
  const prompt = buildDjAnnouncementPrompt({
    track: { title: "Noche Viva", artist: "Artista Local" },
    nextTrack: { title: "Siguiente Tema", artist: "Otro Grupo" },
    energy: "up",
    directionGoal: "pop de los 90 para bailar",
    mood: "party",
    sequence: 4,
    recentAnnouncements: ["¡Seguimos con toda la energía!"],
  });
  assert.ok(prompt);
  assert.ok(prompt.includes("Noche Viva"));
  assert.ok(prompt.includes("Siguiente Tema"));
  assert.ok(prompt.includes("pop de los 90 para bailar"));
  assert.ok(prompt.includes("¡Seguimos con toda la energía!"));
  assert.ok(prompt.includes("pregunta corta"));
  assert.ok(prompt.includes("no inventes"));
});

test("contextual prompt is bounded and rejects missing track title", () => {
  assert.equal(buildDjAnnouncementPrompt({ track: { title: " ", artist: "Artista" }, energy: "steady" }), null);
  const prompt = buildDjAnnouncementPrompt({
    track: { title: "T".repeat(200), artist: "A".repeat(200) },
    directionGoal: "G".repeat(500),
    recentAnnouncements: Array.from({ length: 20 }, () => "R".repeat(300)),
    energy: "steady",
  });
  assert.ok(prompt);
  assert.ok(prompt.length < 2_500);
});

test("generated voice text is cleaned, bounded and rejects empty output", () => {
  assert.equal(cleanGeneratedDjAnnouncement("   "), null);
  assert.equal(cleanGeneratedDjAnnouncement("DJ: ¡Qué buena energía!"), "¡Qué buena energía!");
  assert.ok((cleanGeneratedDjAnnouncement("A".repeat(300)) ?? "").length <= 220);
});
