import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("retry", () => {
  it("deve tentar novamente quando o processamento falhar", async () => {
    const { app, dependencies } = createApp({
      consumerPollingIntervalMs: 1
    });

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("llm-transient-fail-1"));

    await dependencies.consumer.processNext();

    assert.equal(dependencies.queue.stats().retryScheduled, 1);
  });

  it("deve aplicar retry apenas para falhas transitorias", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("llm-permanent-fail-2"));

    await dependencies.consumer.processNext();

    assert.equal(dependencies.queue.stats().retryScheduled, 0);
    assert.equal(dependencies.queue.stats().deadLetter, 1);
  });

  it("deve mover para DLQ apos 3 tentativas", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("llm-transient-fail-2"));

    await dependencies.consumer.processNext();
    await new Promise((resolve) => setTimeout(resolve, 40));
    await dependencies.consumer.processNext();
    await new Promise((resolve) => setTimeout(resolve, 80));
    await dependencies.consumer.processNext();

    assert.equal(dependencies.queue.stats().deadLetter, 1);
  });
});
