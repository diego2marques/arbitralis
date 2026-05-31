import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("webhook auth", () => {
  it("deve rejeitar webhook sem autenticacao valida", async () => {
    const { app } = createApp();

    const response = await request(app)
      .post("/webhook/acordos")
      .send(createValidPayload());

    assert.equal(response.status, 401);
  });

  it("deve respeitar limite de tamanho de payload", async () => {
    const { app } = createApp({
      maxPayloadBytes: 10
    });

    const response = await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    assert.equal(response.status, 413);
  });
});
