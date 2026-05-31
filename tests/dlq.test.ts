import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("dlq", () => {
  it("deve registrar motivo correto na DLQ", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("llm-permanent-fail-dlq"));

    await dependencies.consumer.processNext();

    const deadLetters = dependencies.queue.getDeadLetters();
    assert.equal(deadLetters.length, 1);
    assert.equal(deadLetters[0]?.reason, "PERMANENT_BUSINESS_RULE_ERROR");
  });
});
