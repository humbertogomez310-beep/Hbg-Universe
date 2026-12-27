import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
// TODO: test de integración con montaje real de UniversoModule: verificar restore y wiring de chat.
// Requiere @testing-library/react + jsdom; reservarlo para un bloque propio.
import {
  buildRemoteConversation,
  CHAT_HISTORY_KEY,
  clearChatHistory,
  createWelcomeMessage,
  parseChatHistory,
  persistCompletedChatTurn,
  restoreChatHistory,
} from "./universoAI.ts";

const message = (from, text, time = "12:34") => ({ from, text, time });

test("parseChatHistory rechaza valores que no son arrays", () => {
  assert.deepEqual(parseChatHistory("string"), []);
});

test("parseChatHistory rechaza elementos con forma inválida", () => {
  assert.deepEqual(parseChatHistory([{ bad: "shape" }]), []);
});

test("parseChatHistory valida y conserva arrays válidos", () => {
  const history = [message("user", "hola"), message("core", "Hola.")];
  assert.deepEqual(parseChatHistory(history), history);
});

test("parseChatHistory limita 60 mensajes a los últimos 50", () => {
  const history = Array.from({ length: 60 }, (_, index) => message(index % 2 ? "core" : "user", String(index)));
  const parsed = parseChatHistory(history);
  assert.equal(parsed.length, 50);
  assert.equal(parsed[0].text, "10");
  assert.equal(parsed[49].text, "59");
});

test("restoreChatHistory restaura historial válido sin welcome", () => {
  const history = [message("user", "hola"), message("core", "Hola...")];
  assert.deepEqual(restoreChatHistory(history), history);
});

test("restoreChatHistory usa welcome cuando no hay historial", () => {
  const welcome = createWelcomeMessage(new Date("2026-12-15T12:34:00"));
  assert.deepEqual(restoreChatHistory(undefined, welcome), [welcome]);
});

test("restoreChatHistory usa welcome ante memoria corrupta sin lanzar error", () => {
  const welcome = createWelcomeMessage(new Date("2026-12-15T12:34:00"));
  assert.deepEqual(restoreChatHistory("valor corrupto", welcome), [welcome]);
});

test("un turno completo persiste exactamente una vez con user + core", () => {
  const writes = [];
  const welcome = createWelcomeMessage(new Date("2026-12-15T12:34:00"));
  const user = message("user", "hola");
  const core = message("core", "Hola...");
  const order = [];
  const completed = persistCompletedChatTurn(
    [welcome],
    user,
    core,
    (messages) => order.push({ type: "state", messages }),
    (key, value) => { order.push({ type: "remember", key, value }); writes.push({ key, value }); },
  );
  assert.deepEqual(order.map((entry) => entry.type), ["state", "remember"]);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].key, CHAT_HISTORY_KEY);
  assert.deepEqual(writes[0].value, [user, core]);
  assert.deepEqual(completed, [user, core]);
});

test("un fallo de remember no rompe la finalización del turno", () => {
  const completed = persistCompletedChatTurn(
    [],
    message("user", "hola"),
    message("core", "Hola"),
    () => {},
    () => { throw new Error("storage unavailable"); },
  );
  assert.equal(completed.length, 2);
});

test("30 turnos mantienen y persisten solo los últimos 50 mensajes", () => {
  let history = [];
  let lastPersisted = [];
  for (let turn = 0; turn < 30; turn += 1) {
    history = persistCompletedChatTurn(
      history,
      message("user", `user-${turn}`),
      message("core", `core-${turn}`),
      () => {},
      (_key, value) => { lastPersisted = value; },
    );
  }
  assert.equal(history.length, 50);
  assert.equal(lastPersisted.length, 50);
  assert.equal(lastPersisted[0].text, "user-5");
  assert.equal(lastPersisted[49].text, "core-29");
});

test("borrar historial olvida el namespace y restablece welcome", () => {
  let forgottenKey = "";
  let visibleMessages = [];
  const welcome = createWelcomeMessage(new Date("2026-12-15T12:34:00"));
  clearChatHistory((key) => { forgottenKey = key; }, (messages) => { visibleMessages = messages; }, welcome);
  assert.equal(forgottenKey, CHAT_HISTORY_KEY);
  assert.deepEqual(visibleMessages, [welcome]);
});

test("request remoto conserva los últimos 12 mensajes", () => {
  const history = Array.from({ length: 50 }, (_, index) => message(index % 2 ? "core" : "user", String(index)));
  const conversation = buildRemoteConversation(history.slice(0, 49), history[49]);
  assert.equal(conversation.length, 12);
  assert.equal(conversation[0].content, "38");
  assert.equal(conversation[11].content, "49");
});

test("request remoto envía los cinco mensajes cuando el historial es menor que 12", () => {
  const history = Array.from({ length: 5 }, (_, index) => message(index % 2 ? "core" : "user", String(index)));
  const conversation = buildRemoteConversation(history.slice(0, 4), history[4]);
  assert.equal(conversation.length, 5);
  assert.deepEqual(conversation.map((item) => item.content), ["0", "1", "2", "3", "4"]);
});

test("dashboard brand and lower Core action point to HBG chat without invented identity", () => {
  const landing = readFileSync(new URL("../components/UniversoLanding.tsx", import.meta.url), "utf8");
  assert.match(landing, /aria-label="Emblema abstracto de la marca HBG"/);
  assert.match(landing, /hbg-signature-metal/);
  assert.doesNotMatch(landing, /Humberto Gómez Pedro/);
  assert.match(landing, /onClick=\{\(\) => setShowCore\(true\)\}/);
  assert.match(landing, /Abrir chat HBG CORE/);
});

test("HBG Core composer is multiline and mobile layout keeps it in the visible flex viewport", () => {
  const source = readFileSync(new URL("./universo.tsx", import.meta.url), "utf8");
  const mobile = readFileSync(new URL("../styles/mobile.css", import.meta.url), "utf8");
  const experience = readFileSync(new URL("../styles/hbg-living-experience.css", import.meta.url), "utf8");
  assert.match(source, /const inputRef = useRef<HTMLTextAreaElement>\(null\)/);
  assert.match(source, /<textarea[\s\S]*?className="hbg-input hbg-core-composer-field"/);
  assert.match(source, /event\.key === "Enter" && !event\.shiftKey/);
  assert.match(source, /scrollHeight, 116/);
  assert.match(mobile, /\.hbg-main:has\(\.hbg-core-module-chat\)[\s\S]*?overflow: hidden/);
  assert.match(mobile, /\.hbg-core-chat-messages\s*\{[^}]*overflow-y: auto/s);
  assert.match(mobile, /\.hbg-core-chat-input\s*\{[^}]*position: relative/s);
  assert.match(experience, /\.hbg-app-experience-core:has\(\.hbg-core-module-chat\)/);
  assert.match(experience, /\.hbg-panel:has\(\.hbg-core-module-chat\) > \.module-enter\s*\{[^}]*height: 100%/s);
  assert.match(experience, /\.hbg-panel:has\(\.hbg-core-module-chat\) > \.module-enter > \.hbg-landing-core\s*\{[^}]*overflow: hidden/s);
});

test("INSTINTO keeps its creative purpose inside the same cosmic visual system as VIBRA", () => {
  const instinto = readFileSync(new URL("./instinto.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../styles/hbg-living-experience.css", import.meta.url), "utf8");
  assert.match(instinto, /estudio creativo · inteligencia · notas · letras · ideas/);
  assert.match(styles, /\.hbg-app-experience-instinto\s*\{[^}]*--app-accent: #4bdcff/s);
  assert.match(styles, /\.hbg-app-experience-instinto \.mod-header \+ div\s*\{[^}]*grid-template-columns: repeat\(8, minmax\(0, 1fr\)\)/s);
  assert.match(styles, /\.hbg-app-experience-instinto \.hbg-card\s*\{[^}]*border-radius: 17px/s);
  assert.match(styles, /\.hbg-app-experience-instinto \.hbg-textarea\s*\{[^}]*min-height: 120px/s);
});
