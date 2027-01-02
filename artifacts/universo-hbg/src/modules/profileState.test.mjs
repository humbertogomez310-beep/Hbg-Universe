import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { getProfileLevel, readProfileProgress, recordUniverseVisit, saveProfileProgress } from "./profileState.ts";

function installStorage() {
  const local = new Map();
  const session = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => local.get(key) ?? null,
      setItem: (key, value) => local.set(key, value),
    },
    sessionStorage: {
      getItem: (key) => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, value),
    },
  };
  return { local, session };
}

test("profile starts with an empty XP bar and records one Universe visit per browser session", () => {
  installStorage();
  assert.deepEqual(readProfileProgress(), { visits: 0, xp: 0, avatarColor: "#8b5cf6" });
  assert.deepEqual(recordUniverseVisit(), { visits: 1, xp: 100, avatarColor: "#8b5cf6" });
  assert.deepEqual(recordUniverseVisit(), { visits: 1, xp: 100, avatarColor: "#8b5cf6" });
});

test("a new browser session records the next Universe visit", () => {
  const storage = installStorage();
  recordUniverseVisit();
  storage.session.clear();
  assert.deepEqual(recordUniverseVisit(), { visits: 2, xp: 200, avatarColor: "#8b5cf6" });
});

test("resetting progression preserves the previously selected avatar color", () => {
  const { local } = installStorage();
  local.set("hbg_profile_progress_v1", JSON.stringify({ visits: 88, xp: 9000, avatarColor: "#22d3ee" }));
  assert.deepEqual(readProfileProgress(), { visits: 0, xp: 0, avatarColor: "#22d3ee" });
});


test("migrating the previous profile clears old XP once while preserving visits and avatar", () => {
  const { local } = installStorage();
  local.set("hbg_profile_progress_v2", JSON.stringify({ visits: 9, xp: 1250, avatarColor: "#22d3ee" }));
  assert.deepEqual(readProfileProgress(), { visits: 9, xp: 0, avatarColor: "#22d3ee" });
  assert.deepEqual(JSON.parse(local.get("hbg_profile_progress_v3")), { visits: 9, xp: 0, avatarColor: "#22d3ee" });
});

test("profile progress rejects invalid visit counts, XP and avatar colors", () => {
  const { local } = installStorage();
  local.set("hbg_profile_progress_v3", JSON.stringify({ visits: -1, xp: -20, avatarColor: "url(javascript:alert(1))" }));
  assert.deepEqual(readProfileProgress(), { visits: 0, xp: 0, avatarColor: "#8b5cf6" });
});

test("profile preferences persist a supported avatar color", () => {
  installStorage();
  saveProfileProgress({ visits: 3, xp: 300, avatarColor: "#22d3ee" });
  assert.deepEqual(readProfileProgress(), { visits: 3, xp: 300, avatarColor: "#22d3ee" });
});

test("profile preserves level 12 at zero XP and advances at each 2,000 XP threshold", () => {
  assert.deepEqual(getProfileLevel(0), { level: 12, currentXp: 0, xpForNextLevel: 2000, totalXp: 0 });
  assert.deepEqual(getProfileLevel(100), { level: 12, currentXp: 100, xpForNextLevel: 2000, totalXp: 100 });
  assert.deepEqual(getProfileLevel(2000), { level: 13, currentXp: 0, xpForNextLevel: 2000, totalXp: 2000 });
  assert.deepEqual(getProfileLevel(4250), { level: 14, currentXp: 250, xpForNextLevel: 2000, totalXp: 4250 });
});

test("Universe visits continue accumulating after a level threshold", () => {
  const { session } = installStorage();
  saveProfileProgress({ visits: 19, xp: 2000, avatarColor: "#8b5cf6" });
  assert.deepEqual(recordUniverseVisit(), { visits: 20, xp: 2100, avatarColor: "#8b5cf6" });
  assert.equal(getProfileLevel(readProfileProgress().xp).level, 13);
  session.clear();
  assert.deepEqual(recordUniverseVisit(), { visits: 21, xp: 2200, avatarColor: "#8b5cf6" });
});

test("Home XP progress bar uses only XP earned within the current level", () => {
  const home = readFileSync(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  assert.match(home, /aria-valuenow=\{profileLevel\.currentXp\}/);
  assert.match(home, /profileLevel\.currentXp \/ profileLevel\.xpForNextLevel/);
  assert.doesNotMatch(home, /aria-valuenow=\{profileProgress\.xp\}/);
});
