import { randomUUID } from "crypto";

export function createCorrelationId(): string {
  return randomUUID();
}

export function createMessageId(): string {
  return randomUUID();
}
