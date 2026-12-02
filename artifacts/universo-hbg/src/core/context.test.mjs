import assert from "node:assert/strict";
import test from "node:test";
import { HBGContextStore } from "./context.ts";

test("a failing context subscriber does not interrupt updates or later subscribers", () => {
  const context = new HBGContextStore();
  const received = [];
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args);
  try {
    context.subscribe(() => {
      throw new Error("context observer failure");
    });
    context.subscribe((key, value) => {
      received.push({ key, value });
    });

    assert.doesNotThrow(() => context.set("user.theme", "dark"));
    assert.equal(context.get("user.theme"), "dark");
    assert.equal(context.delete("user.theme"), true);
    assert.doesNotThrow(() => context.clear());

    assert.deepEqual(received, [
      { key: "user.theme", value: "dark" },
      { key: "user.theme", value: undefined },
    ]);
    assert.equal(errors.length, 2);
  } finally {
    console.error = originalError;
  }
});

test("context unsubscribe takes effect immediately during a notification snapshot", () => {
  const context = new HBGContextStore();
  const received = [];
  let unsubscribeSecond;
  context.subscribe(() => {
    received.push("first");
    unsubscribeSecond();
  });
  unsubscribeSecond = context.subscribe(() => received.push("second"));
  context.subscribe(() => received.push("third"));

  context.set("lifecycle", 1);
  unsubscribeSecond();
  unsubscribeSecond();
  context.set("lifecycle", 2);

  assert.deepEqual(received, ["first", "third", "first", "third"]);
});
