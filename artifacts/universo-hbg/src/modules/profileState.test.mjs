import assert from "node:assert/strict";
import test from "node:test";

import { getProfileLevel, readProfileProgress, recordProfileVisit, saveProfileProgress } from "./profileState.ts";

function installStorage() {
  const values = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  };
}

test("profile starts at the owner-specified level XP and records genuine visits", () => {
  installStorage();
  assert.deepEqual(readProfileProgress(), { visits: 0, xp: 1250, avatarColor: "#8b5cf6" });
  assert.deepEqual(recordProfileVisit(), { visits: 1, xp: 1250, avatarColor: "#8b5cf6" });
  assert.deepEqual(recordProfileVisit(), { visits: 2, xp: 1275, avatarColor: "#8b5cf6" });
});

test("profile progress rejects invalid XP and avatar colors", () => {
  installStorage();
  window.localStorage.setItem("hbg_profile_progress_v1", JSON.stringify({ visits: -1, xp: 4000, avatarColor: "url(javascript:alert(1))" }));
  assert.deepEqual(readProfileProgress(), { visits: 0, xp: 4000, avatarColor: "#8b5cf6" });
});

test("profile preferences persist a supported avatar color", () => {
  installStorage();
  saveProfileProgress({ visits: 3, xp: 1300, avatarColor: "#22d3ee" });
  assert.deepEqual(readProfileProgress(), { visits: 3, xp: 1300, avatarColor: "#22d3ee" });
});


test("profile levels begin at one and advance from cumulative XP without resetting progress", () => {
  installStorage();
  assert.deepEqual(getProfileLevel(0), { level: 1, currentXp: 0, xpForNextLevel: 2000, totalXp: 0 });
  assert.deepEqual(getProfileLevel(1250), { level: 1, currentXp: 1250, xpForNextLevel: 2000, totalXp: 1250 });
  assert.deepEqual(getProfileLevel(2000), { level: 2, currentXp: 0, xpForNextLevel: 2000, totalXp: 2000 });
  assert.deepEqual(getProfileLevel(4250), { level: 3, currentXp: 250, xpForNextLevel: 2000, totalXp: 4250 });
});

test("profile XP continues accumulating after a level threshold", () => {
  installStorage();
  saveProfileProgress({ visits: 30, xp: 2000, avatarColor: "#8b5cf6" });
  assert.deepEqual(recordProfileVisit(), { visits: 31, xp: 2025, avatarColor: "#8b5cf6" });
  assert.equal(getProfileLevel(readProfileProgress().xp).level, 2);
});
