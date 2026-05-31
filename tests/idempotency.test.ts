import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("idempotencia", () => {
  it("deve evitar processamento duplicado do mesmo acordo", async () => {
    const { app, dependencies } = createApp();

    const firstResponse = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("agr-dup"));

    const secondResponse = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("agr-dup"));

    assert.equal(firstResponse.status, 202);
    assert.equal(secondResponse.status, 202);
    assert.equal(dependencies.queue.stats().pending, 1);
  });

  it("deve evitar envio outbound duplicado", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("outbound-dup"));

    await dependencies.consumer.processNext();

    dependencies.queue.enqueue({
      messageId: "msg-dup",
      correlationId: "corr-dup",
      agreementId: "outbound-dup",
      payload: createValidPayload("outbound-dup"),
      attempts: 0,
      maxAttempts: 3,
      payloadVersion: "1.0",
      createdAt: new Date().toISOString()
    });

    await dependencies.consumer.processNext();

    const outboundEvents = dependencies.logger
      .getEntries()
      .filter((entry) => entry.event === "outbound.sent");

    assert.equal(outboundEvents.length, 1);
  });
});
