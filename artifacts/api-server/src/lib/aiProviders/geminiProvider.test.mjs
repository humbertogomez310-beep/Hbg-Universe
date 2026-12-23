import assert from "node:assert/strict";
import test from "node:test";
import { CoreChatError } from "../coreChat.ts";
import {
  createGeminiProvider,
  DEFAULT_GEMINI_MODEL,
} from "./geminiProvider.ts";

test("Gemini provider uses the OpenAI-compatible chat endpoint and maps messages", async () => {
  let request;
  const provider = createGeminiProvider({
    apiKey: "test-gemini-secret",
    model: "test-gemini-model",
    fetcher: async (url, init) => {
      request = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({
        id: "chatcmpl_gemini_test",
        choices: [{ message: { role: "assistant", content: "Respuesta desde Gemini." } }],
      }), { status: 200 });
    },
  });

  const reply = await provider.chat([
    { role: "user", content: "Hola" },
    { role: "assistant", content: "¡Hola!" },
    { role: "user", content: "¿Qué es HBG Core?" },
  ], { maxOutputTokens: 1_100 });

  assert.equal(provider.name, "gemini");
  assert.equal(request.url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.headers.Authorization, "Bearer test-gemini-secret");
  assert.equal(request.init.headers["Content-Type"], "application/json");
  assert.equal(request.body.model, "test-gemini-model");
  assert.equal(request.body.messages[0].role, "system");
  assert.match(request.body.messages[0].content, /HBG CORE/);
  assert.deepEqual(request.body.messages.slice(1), [
    { role: "user", content: "Hola" },
    { role: "assistant", content: "¡Hola!" },
    { role: "user", content: "¿Qué es HBG Core?" },
  ]);
  assert.equal(request.body.max_tokens, 1_100);
  assert.equal(reply.text, "Respuesta desde Gemini.");
  assert.equal(reply.model, "test-gemini-model");
  assert.equal(reply.requestId, "chatcmpl_gemini_test");
});

test("Gemini provider uses the current free-tier default model", () => {
  const provider = createGeminiProvider({
    apiKey: "test-secret",
    fetcher: async () => new Response(JSON.stringify({
      choices: [{ message: { content: "ok" } }],
    }), { status: 200 }),
  });
  assert.equal(DEFAULT_GEMINI_MODEL, "gemini-helium");
  assert.equal(provider.isAvailable(), true);
});

test("Gemini provider without a key returns the explicit missing-key error", async () => {
  const provider = createGeminiProvider({ apiKey: "" });
  assert.equal(provider.isAvailable(), false);
  await assert.rejects(
    provider.chat([{ role: "user", content: "Hola" }]),
    (error) => error instanceof CoreChatError &&
      error.code === "AI_PROVIDER_NOT_CONFIGURED" &&
      error.message === "missing GEMINI_API_KEY",
  );
});

test("Gemini provider reports HTTP 429 honestly as a temporary quota limit", async () => {
  const provider = createGeminiProvider({
    apiKey: "test-secret",
    fetcher: async () => new Response(JSON.stringify({ error: { message: "private detail" } }), { status: 429 }),
  });
  await assert.rejects(
    provider.chat([{ role: "user", content: "Hola" }]),
    (error) => error instanceof CoreChatError &&
      error.code === "AI_PROVIDER_BUSY" &&
      error.status === 503 &&
      /cuota gratuita/.test(error.message) &&
      !error.message.includes("private detail"),
  );
});

test("Gemini provider accepts text blocks and rejects an empty completion", async () => {
  const provider = createGeminiProvider({
    apiKey: "test-secret",
    fetcher: async () => new Response(JSON.stringify({
      choices: [{ message: { content: [{ type: "text", text: "Parte uno." }, { type: "text", text: "Parte dos." }] } }],
    }), { status: 200 }),
  });
  const reply = await provider.chat([{ role: "user", content: "Hola" }]);
  assert.equal(reply.text, "Parte uno.\nParte dos.");

  const emptyProvider = createGeminiProvider({
    apiKey: "test-secret",
    fetcher: async () => new Response(JSON.stringify({ choices: [] }), { status: 200 }),
  });
  await assert.rejects(
    emptyProvider.chat([{ role: "user", content: "Hola" }]),
    (error) => error instanceof CoreChatError && error.code === "AI_PROVIDER_INVALID_RESPONSE",
  );
});
