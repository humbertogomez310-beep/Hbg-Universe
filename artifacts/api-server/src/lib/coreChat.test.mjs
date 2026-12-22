import assert from "node:assert/strict";
import test from "node:test";
import {
  coreAIStatus,
  CoreChatError,
  createCoreReplyGenerator,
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
  const previous = process.env.AI_PROVIDER;
  try {
    process.env.AI_PROVIDER = "openai";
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
  } finally {
    if (previous === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = previous;
  }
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

test("AI_PROVIDER is inferred from configured keys and otherwise remains local", () => {
  const names = ["AI_PROVIDER", "GEMINI_API_KEY", "OPENAI_API_KEY"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    for (const name of names) delete process.env[name];
    assert.equal(getActiveProvider().name, "local");

    process.env.OPENAI_API_KEY = "openai-test-key";
    assert.equal(getActiveProvider().name, "openai");

    process.env.GEMINI_API_KEY = "gemini-test-key";
    assert.equal(getActiveProvider().name, "gemini");

    process.env.AI_PROVIDER = "openai";
    assert.equal(getActiveProvider().name, "openai");
    process.env.AI_PROVIDER = "local";
    assert.equal(getActiveProvider().name, "local");
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test("AI_PROVIDER=gemini is selected explicitly and does not borrow the OpenAI key", () => {
  const names = ["AI_PROVIDER", "GEMINI_API_KEY", "OPENAI_API_KEY"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.AI_PROVIDER = "gemini";
    delete process.env.GEMINI_API_KEY;
    process.env.OPENAI_API_KEY = "openai-only-key";
    assert.equal(getActiveProvider().name, "gemini");
    assert.equal(getActiveProvider().isAvailable(), false);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test("coreAIStatus infers the provider but still requires HBG_AI_REMOTE_ENABLED", () => {
  assert.deepEqual(
    coreAIStatus({ GEMINI_API_KEY: "configured", GEMINI_MODEL: "test-gemini" }),
    { available: false, provider: "gemini", model: "test-gemini" },
  );
  assert.deepEqual(
    coreAIStatus({
      GEMINI_API_KEY: "configured",
      HBG_AI_REMOTE_ENABLED: "true",
    }),
    { available: true, provider: "gemini", model: "gemini-helium" },
  );
  assert.deepEqual(
    coreAIStatus({}),
    { available: false, provider: "local", model: "local" },
  );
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
        error.message === 'AI_PROVIDER desconocido: "unknown". Valores permitidos: gemini, openai, local.',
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

test("generateCoreReply delegates to a mock AIProvider and preserves the reply contract", async () => {
  const messages = [{ role: "user", content: "Hola" }];
  let chatCalls = 0;
  let receivedMessages;
  let receivedOptions;
  const mockProvider = {
    name: "openai",
    isAvailable: () => true,
    async chat(nextMessages, options) {
      chatCalls += 1;
      receivedMessages = nextMessages;
      receivedOptions = options;
      return {
        text: "Respuesta del provider simulado.",
        model: "mock-provider-model",
        requestId: "req_provider_mock",
      };
    },
  };
  const generateWithMockProvider = createCoreReplyGenerator((providerOptions) => {
    assert.equal(providerOptions.apiKey, "test-secret");
    assert.equal(providerOptions.model, "mock-provider-model");
    return mockProvider;
  });

  const reply = await generateWithMockProvider(messages, {
    apiKey: "test-secret",
    remoteEnabled: true,
    model: "mock-provider-model",
    additionalInstructions: "instrucciones de prueba",
    maxOutputTokens: 1_200,
  });

  assert.equal(chatCalls, 1);
  assert.deepEqual(receivedMessages, messages);
  assert.deepEqual(receivedOptions, {
    additionalInstructions: "instrucciones de prueba",
    maxOutputTokens: 1_200,
  });
  assert.deepEqual(reply, {
    text: "Respuesta del provider simulado.",
    model: "mock-provider-model",
    requestId: "req_provider_mock",
  });
});
