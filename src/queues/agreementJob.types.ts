import type { AgreementWebhookPayload } from "../validators/agreementPayload.schema";

export type AgreementMessage = {
  messageId: string;
  correlationId: string;
  agreementId: string;
  payload: AgreementWebhookPayload;
  attempts: number;
  maxAttempts: number;
  payloadVersion: string;
  createdAt: string;
  headers?: Record<string, string>;
};

export type JobState =
  | "pending"
  | "processing"
  | "retry_scheduled"
  | "succeeded"
  | "dead_lettered";

export type DeadLetterJob = {
  messageId: string;
  correlationId: string;
  agreementId: string;
  attempts: number;
  firstFailedAt: string;
  lastFailedAt: string;
  reason: string;
  errorCategory: "transient_exhausted" | "permanent";
  lastErrorMessage: string;
  originalPayload: AgreementWebhookPayload;
};

export type QueueStats = {
  pending: number;
  processing: number;
  retryScheduled: number;
  deadLetter: number;
  oldestPendingAgeMs: number;
};
