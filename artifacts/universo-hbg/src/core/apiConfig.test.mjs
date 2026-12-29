import assert from "node:assert/strict";
import test from "node:test";
import { deviceSyncBuildEnabled, hbgApiUrl, remoteApiEnabled } from "./apiConfig.ts";

test("remote API stays disabled unless a server-backed build opts in", () => {
  assert.equal(remoteApiEnabled(undefined), false);
});

test("static Local-first release can disable remote API calls explicitly", () => {
  assert.equal(remoteApiEnabled("false"), false);
});

test("remote API remains enabled when explicitly configured", () => {
  assert.equal(remoteApiEnabled("true"), true);
});

test("remote API URL defaults to same-origin and normalizes absolute API origins", async () => {
  const { hbgApiUrl } = await import("./apiConfig.ts");
  assert.equal(hbgApiUrl("/api/core/songwriter", undefined), "/api/core/songwriter");
  assert.equal(
    hbgApiUrl("api/core/songwriter", "https://hbg-core-api.example.onrender.com/"),
    "https://hbg-core-api.example.onrender.com/api/core/songwriter",
  );
});

test("remote API URL rejects credentials and non-HTTP protocols", async () => {
  const { hbgApiUrl } = await import("./apiConfig.ts");
  assert.throws(() => hbgApiUrl("/api/core/songwriter", "javascript:alert(1)"), /HTTP\(S\)/);
  assert.throws(() => hbgApiUrl("/api/core/songwriter", "https://user:pass@example.com"), /credenciales/);
});

test("hbgApiUrl: sin base configurada devuelve path relativo", () => {
  assert.equal(hbgApiUrl("/api/auth/me", undefined), "/api/auth/me");
  assert.equal(hbgApiUrl("/api/auth/me", ""), "/api/auth/me");
  assert.equal(hbgApiUrl("api/auth/me", undefined), "/api/auth/me");
});

test("hbgApiUrl: con base configurada devuelve URL absoluta", () => {
  assert.equal(hbgApiUrl("/api/auth/me", "https://api.hbg.app"), "https://api.hbg.app/api/auth/me");
});

test("hbgApiUrl: base con puerto", () => {
  assert.equal(hbgApiUrl("/api/core/chat", "http://localhost:4000"), "http://localhost:4000/api/core/chat");
});

test("hbgApiUrl: base inválida lanza error", () => {
  assert.throws(() => hbgApiUrl("/api/auth", "no-es-url"));
});

test("hbgApiUrl: base con credenciales lanza error", () => {
  assert.throws(() => hbgApiUrl("/api/auth", "https://user:pass@api.hbg.app"));
});

test("hbgApiUrl: base con protocolo no HTTP lanza error", () => {
  assert.throws(() => hbgApiUrl("/api/auth", "ftp://api.hbg.app"));
});

test("device sync requires both explicit API and dedicated sync build flags", () => {
  assert.equal(deviceSyncBuildEnabled("true", "true"), true);
  assert.equal(deviceSyncBuildEnabled("true", "false"), false);
  assert.equal(deviceSyncBuildEnabled("false", "true"), false);
  assert.equal(deviceSyncBuildEnabled(undefined, "true"), false);
});
