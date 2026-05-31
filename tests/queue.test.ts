import assert from "node:assert/strict";
import { InMemoryQueue } from "../src/queues/inMemoryQueue";
import { createValidPayload } from "./helpers";
import { describe, it } from "./testkit";

describe("queue", () => {
  it("deve respeitar fluxo basico de enqueue e reserve", () => {
    const queue = new InMemoryQueue();

    queue.enqueue({
      messageId: "msg-1",
      correlationId: "corr-1",
      agreementId: "agr-1",
      payload: createValidPayload(),
      attempts: 0,
      maxAttempts: 3,
      payloadVersion: "1.0",
      createdAt: new Date().toISOString()
    });

    const reserved = queue.reserve();

    assert.equal(reserved?.messageId, "msg-1");
    assert.equal(queue.stats().processing, 1);
  });
});
