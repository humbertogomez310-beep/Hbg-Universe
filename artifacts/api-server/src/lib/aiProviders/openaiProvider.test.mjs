import assert from "node:assert/strict";
import test from "node:test";
import {
  CoreChatError,
  extractCoreResponseText,
  SONGWRITER_INSTRUCTIONS,
} from "../coreChat.ts";
import { createOpenAIProvider } from "./openaiProvider.ts";

test("OpenAI provider extracts text only from Responses API message output", () => {
  assert.equal(
    extractCoreResponseText({
      output: [
        { type: "reasoning", content: [] },
        {
          type: "message",
          content: [
            { type: "output_text", text: "Primera parte." },
            { type: "refusal", refusal: "not exposed" },
            { type: "output_text", text: "Segunda parte." },
          ],
        },
      ],
    }),
    "Primera parte.\nSegunda parte.",
  );
  assert.equal(extractCoreResponseText({ output: [] }), null);
});

test("OpenAI provider calls the Responses API without enabling tools or response storage", async () => {
  let request;
  const provider = createOpenAIProvider({
    apiKey: "test-secret",
    model: "test-model",
    fetcher: async (url, init) => {
      request = { url, init, body: JSON.parse(init.body) };
      return new Response(
        JSON.stringify({
          output: [{
            type: "message",
            content: [{ type: "output_text", text: "HBG CORE coordina capacidades locales." }],
          }],
        }),
        { status: 200, headers: { "x-request-id": "req_test_123" } },
      );
    },
  });
  const reply = await provider.chat([{ role: "user", content: "Explícame qué hace HBG Core." }]);

  assert.equal(request.url, "https://api.openai.com/v1/responses");
  assert.equal(request.init.headers.Authorization, "Bearer test-secret");
  assert.equal(request.init.headers["Content-Type"], "application/json");
  assert.equal(request.body.model, "test-model");
  assert.equal(request.body.store, false);
  assert.equal("tools" in request.body, false);
  assert.equal(reply.text, "HBG CORE coordina capacidades locales.");
  assert.equal(reply.model, "test-model");
  assert.equal(reply.requestId, "req_test_123");
});

test("OpenAI provider applies songwriter instructions and expanded output budget", async () => {
  let request;
  const provider = createOpenAIProvider({
    apiKey: "test-secret",
    fetcher: async (_url, init) => {
      request = JSON.parse(init.body);
      return new Response(JSON.stringify({
        output_text: "[VERSO 1]\nLa historia comienza.",
      }), { status: 200 });
    },
  });
  await provider.chat(
    [{ role: "user", content: "Crea una canción sobre empezar de nuevo." }],
    {
      additionalInstructions: SONGWRITER_INSTRUCTIONS,
      maxOutputTokens: 2_400,
    },
  );
  assert.equal(request.max_output_tokens, 2_400);
  assert.equal(request.store, false);
  assert.match(request.instructions, /compositor profesional de INSTINTO/);
  assert.match(request.instructions, /No agregues INTRO/);
});

test("OpenAI provider without an API key returns the preserved configuration error", async () => {
  const provider = createOpenAIProvider({ apiKey: "" });
  await assert.rejects(
    provider.chat([{ role: "user", content: "Hola" }]),
    (error) =>
      error instanceof CoreChatError &&
      error.code === "AI_PROVIDER_NOT_CONFIGURED" &&
      error.message === "La IA remota no está configurada. HBG CORE continúa en modo local.",
  );
});

test("OpenAI provider invokes the injected fetcher exactly once", async () => {
  let calls = 0;
  const provider = createOpenAIProvider({
    apiKey: "test-secret",
    fetcher: async () => {
      calls += 1;
      return new Response(JSON.stringify({ output_text: "ok" }), { status: 200 });
    },
  });
  const reply = await provider.chat([{ role: "user", content: "Hola" }]);
  assert.equal(calls, 1);
  assert.equal(reply.text, "ok");
});
