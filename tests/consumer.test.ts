import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { AgreementConsumer } from "../src/queues/agreement.consumer";
import { InMemoryQueue } from "../src/queues/inMemoryQueue";
import { IdempotencyService } from "../src/services/idempotency.service";
import type { LlmResponse } from "../src/services/llm.service";
import { Logger } from "../src/utils/logger";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("consumer", () => {
  it("deve consumir job da fila", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    const processed = await dependencies.consumer.processNext();

    assert.equal(processed, true);
  });

  it("deve chamar servico outbound apos sucesso da LLM", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    await dependencies.consumer.processNext();

    const events = dependencies.logger.getEntries().map((entry) => entry.event);
    assert.ok(events.includes("outbound.sent"));
    assert.ok(events.includes("job.processing_succeeded"));
  });

  it("deve chamar servico de LLM", async () => {
    const queue = new InMemoryQueue();
    const logger = new Logger();
    const idempotencyService = new IdempotencyService();
    let llmCalls = 0;

    const fakeLlmService = {
      analyzeAgreement: async (): Promise<LlmResponse> => {
        llmCalls += 1;
        return {
          resolution: "ok",
          recommendedAction: "SEND_WHATSAPP_MESSAGE"
        };
      }
    };

    const fakeOutboundService = {
      sendAgreementResolution: async (): Promise<void> => undefined
    };

    queue.enqueue({
      messageId: "msg-llm",
      correlationId: "corr-llm",
      agreementId: "agr-llm",
      payload: createValidPayload("agr-llm"),
      attempts: 0,
      maxAttempts: 3,
      payloadVersion: "1.0",
      createdAt: new Date().toISOString()
    });

    const consumer = new AgreementConsumer(
      queue,
      fakeLlmService as never,
      fakeOutboundService as never,
      idempotencyService,
      logger
    );

    await consumer.processNext();

    assert.equal(llmCalls, 1);
  });

  it("deve registrar conclusao sem PII", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    await dependencies.consumer.processNext();

    const serializedLogs = JSON.stringify(dependencies.logger.getEntries());
    assert.equal(serializedLogs.includes("Joao da Silva"), false);
    assert.equal(serializedLogs.includes("12345678900"), false);
    assert.equal(serializedLogs.includes("+5535999999999"), false);
  });

  it("nao deve processar o mesmo job duas vezes em paralelo", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("agr-concurrency"));

    const [first, second] = await Promise.all([
      dependencies.consumer.processNext(),
      dependencies.consumer.processNext()
    ]);

    const outboundEvents = dependencies.logger
      .getEntries()
      .filter((entry) => entry.event === "outbound.sent");

    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(outboundEvents.length, 1);
  });

  it("deve suportar graceful shutdown sem perder consistencia interna de estado", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload("agr-shutdown"));

    dependencies.consumer.start();
    await dependencies.consumer.stop();

    assert.equal(dependencies.queue.stats().processing, 0);
  });
});
