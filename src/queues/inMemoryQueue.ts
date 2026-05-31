import { AppError } from "../errors/AppError";
import type { Broker, RetryReason } from "./broker.interface";
import type {
  AgreementMessage,
  DeadLetterJob,
  JobState,
  QueueStats
} from "./agreementJob.types";

type QueueRecord = {
  message: AgreementMessage;
  state: JobState;
  availableAt: number;
  firstFailedAt?: string;
};

export class InMemoryQueue implements Broker {
  private readonly records = new Map<string, QueueRecord>();
  private readonly pendingOrder: string[] = [];
  private readonly retryOrder: string[] = [];
  private readonly deadLetters: DeadLetterJob[] = [];

  public constructor(private readonly capacity = 1000) {}

  public enqueue(message: AgreementMessage): void {
    if (this.records.size >= this.capacity) {
      throw new AppError(503, "QUEUE_CAPACITY_EXCEEDED", "Queue capacity exceeded");
    }

    this.records.set(message.messageId, {
      message,
      state: "pending",
      availableAt: Date.now()
    });
    this.pendingOrder.push(message.messageId);
  }

  public reserve(): AgreementMessage | null {
    this.releaseRetries();
    const nextMessageId = this.pendingOrder.shift();

    if (!nextMessageId) {
      return null;
    }

    const record = this.records.get(nextMessageId);

    if (!record || record.state !== "pending") {
      return this.reserve();
    }

    record.state = "processing";
    return record.message;
  }

  public ack(messageId: string): void {
    const record = this.records.get(messageId);

    if (!record) {
      return;
    }

    record.state = "succeeded";
  }

  public retry(message: AgreementMessage, delayMs: number, reason: RetryReason): void {
    const record = this.records.get(message.messageId);

    if (!record) {
      return;
    }

    record.message = message;
    record.state = "retry_scheduled";
    record.availableAt = Date.now() + delayMs;
    record.firstFailedAt ??= new Date().toISOString();
    this.retryOrder.push(message.messageId);
    void reason;
  }

  public deadLetter(message: AgreementMessage, reason: RetryReason): void {
    const record = this.records.get(message.messageId);
    const now = new Date().toISOString();

    this.deadLetters.push({
      messageId: message.messageId,
      correlationId: message.correlationId,
      agreementId: message.agreementId,
      attempts: message.attempts,
      firstFailedAt: record?.firstFailedAt ?? now,
      lastFailedAt: now,
      reason: reason.reason,
      errorCategory: reason.errorCategory,
      lastErrorMessage: reason.lastErrorMessage,
      originalPayload: message.payload
    });

    if (record) {
      record.state = "dead_lettered";
    }
  }

  public stats(): QueueStats {
    this.releaseRetries();

    let processing = 0;
    let retryScheduled = 0;
    let oldestPendingAgeMs = 0;

    for (const record of this.records.values()) {
      if (record.state === "processing") {
        processing += 1;
      }

      if (record.state === "retry_scheduled") {
        retryScheduled += 1;
      }
    }

    const now = Date.now();
    const pendingRecords: QueueRecord[] = [];

    for (const messageId of this.pendingOrder) {
      const record = this.records.get(messageId);

      if (record && record.state === "pending") {
        pendingRecords.push(record);
      }
    }

    if (pendingRecords.length > 0) {
      const oldest = pendingRecords
        .map((record) => now - new Date(record.message.createdAt).getTime())
        .sort((left, right) => right - left)[0];
      oldestPendingAgeMs = oldest ?? 0;
    }

    return {
      pending: pendingRecords.length,
      processing,
      retryScheduled,
      deadLetter: this.deadLetters.length,
      oldestPendingAgeMs
    };
  }

  public getDeadLetters(): DeadLetterJob[] {
    return [...this.deadLetters];
  }

  public getState(messageId: string): string | undefined {
    return this.records.get(messageId)?.state;
  }

  private releaseRetries(): void {
    const now = Date.now();

    for (const messageId of [...this.retryOrder]) {
      const record = this.records.get(messageId);

      if (!record || record.state !== "retry_scheduled") {
        this.removeRetryMessageId(messageId);
        continue;
      }

      if (record.availableAt <= now) {
        record.state = "pending";
        this.pendingOrder.push(messageId);
        this.removeRetryMessageId(messageId);
      }
    }
  }

  private removeRetryMessageId(messageId: string): void {
    const index = this.retryOrder.indexOf(messageId);

    if (index >= 0) {
      this.retryOrder.splice(index, 1);
    }
  }
}
