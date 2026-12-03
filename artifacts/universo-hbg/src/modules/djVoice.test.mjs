import assert from "node:assert/strict";
import test from "node:test";
import { canStartDjAnnouncement, createDjAnnouncement } from "./djVoice.ts";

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
