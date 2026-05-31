import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("health", () => {
  it("deve retornar ok quando nao houver DLQ", async () => {
    const { app } = createApp();

    const response = await request(app).get("/health");

    assert.equal(response.status, 200);
    assert.equal(response.body.status, "ok");
  });

  it("deve retornar degraded quando houver mensagens na DLQ", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("llm-permanent-fail-1"));

    await dependencies.consumer.processNext();

    const response = await request(app).get("/health");

    assert.equal(response.body.status, "degraded");
    assert.equal(response.body.queue.deadLetter, 1);
  });

  it("deve expor contador de retry agendado", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("llm-transient-fail-health"));

    await dependencies.consumer.processNext();

    const response = await request(app).get("/health");

    assert.equal(response.body.queue.retryScheduled, 1);
  });
});
