import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("webhook", () => {
  it("deve retornar 202 Accepted para payload valido", async () => {
    const { app } = createApp();

    const response = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    assert.equal(response.status, 202);
    assert.equal(response.body.status, "accepted");
    assert.equal(typeof response.body.correlationId, "string");
    assert.equal(typeof response.body.messageId, "string");
  });

  it("deve retornar 400 Bad Request para payload invalido", async () => {
    const { app } = createApp();

    const response = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send({
        ...createValidPayload(),
        agreementId: ""
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.status, "error");
  });

  it("deve rejeitar currency diferente de BRL", async () => {
    const { app } = createApp();

    const response = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send({
        ...createValidPayload(),
        case: {
          ...createValidPayload().case,
          currency: "USD"
        }
      });

    assert.equal(response.status, 400);
  });

  it("deve rejeitar campos obrigatorios ausentes", async () => {
    const { app } = createApp();

    const response = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send({
        agreementId: "agr_missing",
        customer: {
          name: "Joao da Silva",
          document: "12345678900"
        },
        case: {
          type: "extrajudicial_agreement",
          amount: 2500.75,
          currency: "BRL"
        }
      });

    assert.equal(response.status, 400);
  });

  it("deve enfileirar mensagem valida", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    assert.equal(dependencies.queue.stats().pending, 1);
  });

  it("nao deve enfileirar mensagem invalida", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send({
        ...createValidPayload(),
        case: {
          ...createValidPayload().case,
          amount: 0
        }
      });

    assert.equal(dependencies.queue.stats().pending, 0);
  });

  it("deve retornar 503 quando a fila atingir a capacidade maxima", async () => {
    const { app } = createApp({
      queueCapacity: 0
    });

    const response = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    assert.equal(response.status, 503);
  });
});
