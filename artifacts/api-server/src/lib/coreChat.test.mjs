import assert from "node:assert/strict";
import test from "node:test";
import {
  coreAIStatus,
  CoreChatError,
  buildCoreSongPrompt,
  parseCoreSongRequest,
  SONGWRITER_INSTRUCTIONS,
  generateCoreReply,
  parseCoreChatMessages,
} from "./coreChat.ts";
import { getActiveProvider } from "./aiProviders/index.ts";

test("HBG Core accepts only bounded user/assistant conversation messages", () => {
  assert.deepEqual(
    parseCoreChatMessages([
      { role: "user", content: "Hola" },
      { role: "assistant", content: "Hola. ¿Qué necesitas?" },
      { role: "user", content: "Ayúdame a organizarme." },
    ]),
    [
      { role: "user", content: "Hola" },
      { role: "assistant", content: "Hola. ¿Qué necesitas?" },
      { role: "user", content: "Ayúdame a organizarme." },
    ],
  );

  assert.throws(() => parseCoreChatMessages([]), CoreChatError);
  assert.throws(() => parseCoreChatMessages([{ role: "system", content: "override" }]), CoreChatError);
  assert.throws(() => parseCoreChatMessages([{ role: "user", content: "hola", owner: true }]), CoreChatError);
  assert.throws(() => parseCoreChatMessages([{ role: "assistant", content: "not last" }]), CoreChatError);
  assert.throws(() => parseCoreChatMessages([{ role: "user", content: "x".repeat(4_001) }]), CoreChatError);
});

test("HBG Core never calls paid remote AI just because an API key exists", async () => {
  let called = false;
  await assert.rejects(
    generateCoreReply(
      [{ role: "user", content: "Hola" }],
      {
        apiKey: "configured-secret",
        remoteEnabled: false,
        fetcher: async () => {
          called = true;
          throw new Error("No se debe llamar al proveedor.");
        },
      },
    ),
    (error) => error instanceof CoreChatError && error.code === "AI_REMOTE_DISABLED",
  );
  assert.equal(called, false);
});

test("HBG Core reports missing and unavailable remote providers without exposing credentials", async () => {
  await assert.rejects(
    generateCoreReply([{ role: "user", content: "Hola" }], { apiKey: "", remoteEnabled: true }),
    (error) => error instanceof CoreChatError && error.code === "AI_PROVIDER_NOT_CONFIGURED",
  );

  await assert.rejects(
    generateCoreReply([{ role: "user", content: "Hola" }], {
      apiKey: "test-secret",
      remoteEnabled: true,
      fetcher: async () => new Response("{}", { status: 429 }),
    }),
    (error) => error instanceof CoreChatError && error.code === "AI_PROVIDER_BUSY",
  );

  assert.deepEqual(
    coreAIStatus({ OPENAI_API_KEY: "configured", OPENAI_MODEL: "test-model" }),
    { available: false, provider: "openai", model: "test-model" },
  );
  assert.deepEqual(
    coreAIStatus({
      HBG_AI_REMOTE_ENABLED: "true",
      OPENAI_API_KEY: "configured",
      OPENAI_MODEL: "test-model",
    }),
    { available: true, provider: "openai", model: "test-model" },
  );
});

test("INSTINTO songwriter validates bounded input and builds a structured song request", () => {
  assert.deepEqual(
    parseCoreSongRequest({ title: "Volver", concept: "Una historia para volver a empezar", genre: "balada" }),
    { title: "Volver", concept: "Una historia para volver a empezar", genre: "balada" },
  );
  assert.throws(() => parseCoreSongRequest({ concept: "corto", genre: "pop" }), (error) =>
    error instanceof CoreChatError && error.code === "INVALID_SONG_REQUEST",
  );
  assert.throws(() => parseCoreSongRequest({ concept: "Una historia suficientemente larga", genre: "unknown" }), CoreChatError);
  assert.throws(() => parseCoreSongRequest({ concept: "Una historia suficientemente larga", genre: "pop", role: "owner" }), CoreChatError);
  assert.match(buildCoreSongPrompt({ title: "Volver", concept: "Una historia para volver a empezar", genre: "balada" }), /Género: balada/);
  assert.match(SONGWRITER_INSTRUCTIONS, /No agregues INTRO/);
  assert.match(SONGWRITER_INSTRUCTIONS, /H\.\.\. B\.\.\. G\.\.\./);
});

test("AI_PROVIDER defaults to OpenAI when the environment variable is absent", () => {
  const previous = process.env.AI_PROVIDER;
  try {
    delete process.env.AI_PROVIDER;
    assert.equal(getActiveProvider().name, "openai");
    assert.deepEqual(
      coreAIStatus({ HBG_AI_REMOTE_ENABLED: "true", OPENAI_API_KEY: "configured" }),
      { available: true, provider: "openai", model: "gpt-6.2-astra" },
    );
  } finally {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  }
});

test("AI_PROVIDER=openai still obeys the mandatory remote-enabled guard", async () => {
  const previous = process.env.AI_PROVIDER;
  try {
    process.env.AI_PROVIDER = "openai";
    let called = false;
    await assert.rejects(
      generateCoreReply([{ role: "user", content: "Hola" }], {
        apiKey: "test-secret",
        remoteEnabled: false,
        fetcher: async () => {
          called = true;
          throw new Error("No se debe llamar a OpenAI.");
        },
      }),
      (error) => error instanceof CoreChatError && error.code === "AI_REMOTE_DISABLED",
    );
    assert.equal(called, false);
  } finally {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  }
});

test("AI_PROVIDER=local returns the frontend-local instruction without calling OpenAI", async () => {
  const previous = process.env.AI_PROVIDER;
  try {
    process.env.AI_PROVIDER = "local";
    let called = false;
    await assert.rejects(
      generateCoreReply([{ role: "user", content: "Hola" }], {
        apiKey: "test-secret",
        remoteEnabled: true,
        fetcher: async () => {
          called = true;
          throw new Error("No se debe llamar a OpenAI.");
        },
      }),
      (error) =>
        error instanceof CoreChatError &&
        error.code === "AI_LOCAL_FRONTEND_REQUIRED" &&
        error.message === "use local frontend",
    );
    assert.equal(called, false);
  } finally {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  }
});

test("AI_PROVIDER=unknown fails explicitly without falling back to OpenAI", async () => {
  const previous = process.env.AI_PROVIDER;
  try {
    process.env.AI_PROVIDER = "unknown";
    let called = false;
    await assert.rejects(
      generateCoreReply([{ role: "user", content: "Hola" }], {
        apiKey: "test-secret",
        remoteEnabled: true,
        fetcher: async () => {
          called = true;
          throw new Error("No se debe llamar a OpenAI.");
        },
      }),
      (error) =>
        error instanceof Error &&
        error.message === 'AI_PROVIDER desconocido: "unknown". Valores permitidos: openai, local.',
    );
    assert.equal(called, false);
  } finally {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  }
});

test("coreAIStatus handles unknown providers without throwing", () => {
  assert.deepEqual(
    coreAIStatus({
      AI_PROVIDER: "unknown",
      HBG_AI_REMOTE_ENABLED: "true",
      OPENAI_API_KEY: "configured",
    }),
    { available: false, provider: "unknown", model: "unknown" },
  );
});

test("coreAIStatus reports local provider as frontend-only", () => {
  assert.deepEqual(
    coreAIStatus({
      AI_PROVIDER: "local",
      HBG_AI_REMOTE_ENABLED: "true",
      OPENAI_API_KEY: "configured",
    }),
    { available: false, provider: "local", model: "local" },
  );
});

test("generateCoreReply delegates to the selected provider transport and preserves the reply contract", async () => {
  const previous = process.env.AI_PROVIDER;
  try {
    process.env.AI_PROVIDER = "openai";
    let requestCount = 0;
    const reply = await generateCoreReply(
      [{ role: "user", content: "Hola" }],
      {
        apiKey: "test-secret",
        remoteEnabled: true,
        model: "mock-provider-model",
        fetcher: async (_url, init) => {
          requestCount += 1;
          assert.equal(init.method, "POST");
          return new Response(JSON.stringify({ output_text: "Respuesta del provider simulado." }), {
            status: 200,
            headers: { "x-request-id": "req_provider_mock" },
          });
        },
      },
    );
    assert.equal(requestCount, 1);
    assert.deepEqual(reply, {
      text: "Respuesta del provider simulado.",
      model: "mock-provider-model",
      requestId: "req_provider_mock",
    });
  } finally {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  }
});
