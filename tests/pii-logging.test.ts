import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../src/app";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("pii logging", () => {
  it("logs nao devem conter payload completo", async () => {
    const { app, dependencies } = createApp();

    await request(app)
      .post("/webhook/acordos")
      .set("x-webhook-token", "dev-token")
      .send(createValidPayload());

    await dependencies.consumer.processNext();

    const serializedLogs = JSON.stringify(dependencies.logger.getEntries());
    assert.equal(serializedLogs.includes("customer"), false);
    assert.equal(serializedLogs.includes("payload"), false);
    assert.equal(serializedLogs.includes("Cliente deseja renegociar divida."), false);
  });
});
