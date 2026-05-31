import type {
  AgreementMessage,
  DeadLetterJob,
  QueueStats
} from "./agreementJob.types";

export type RetryReason = {
  reason: string;
  errorCategory: "transient_exhausted" | "permanent";
  lastErrorMessage: string;
};

export interface Broker {
  enqueue(message: AgreementMessage): void;
  reserve(): AgreementMessage | null;
  ack(messageId: string): void;
  retry(message: AgreementMessage, delayMs: number, reason: RetryReason): void;
  deadLetter(message: AgreementMessage, reason: RetryReason): void;
  stats(): QueueStats;
  getDeadLetters(): DeadLetterJob[];
  getState(messageId: string): string | undefined;
}
