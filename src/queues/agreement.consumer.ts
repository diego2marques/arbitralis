import type { Logger } from "../utils/logger";
import { calculateBackoffDelayMs } from "../utils/backoff";
import { sanitizeError } from "../utils/sanitizeError";
import type { Broker, RetryReason } from "./broker.interface";
import type { AgreementMessage } from "./agreementJob.types";
import type { IdempotencyService } from "../services/idempotency.service";
import type { LlmService } from "../services/llm.service";
import {
  PermanentProcessingError,
  TransientProcessingError
} from "../services/llm.service";
import type { OutboundWhatsappService } from "../services/outboundWhatsapp.service";

export class AgreementConsumer {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  public constructor(
    private readonly broker: Broker,
    private readonly llmService: LlmService,
    private readonly outboundService: OutboundWhatsappService,
    private readonly idempotencyService: IdempotencyService,
    private readonly logger: Logger,
    private readonly pollingIntervalMs = 10
  ) {}

  public start(): void {
    if (this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      void this.processNext();
    }, this.pollingIntervalMs);
  }

  public async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    while (this.isRunning) {
      await new Promise((resolve) => {
        setTimeout(resolve, 1);
      });
    }
  }

  public async processNext(): Promise<boolean> {
    if (this.isRunning) {
      return false;
    }

    const reserved = this.broker.reserve();

    if (!reserved) {
      return false;
    }

    this.isRunning = true;

    try {
      await this.handleMessage({
        ...reserved,
        attempts: reserved.attempts + 1
      });
      return true;
    } finally {
      this.isRunning = false;
    }
  }

  private async handleMessage(message: AgreementMessage): Promise<void> {
    this.logger.info({
      event: "job.processing_started",
      status: "processing",
      agreementId: message.agreementId,
      correlationId: message.correlationId,
      messageId: message.messageId,
      attempts: message.attempts
    });

    try {
      const llmResult = await this.llmService.analyzeAgreement(message.payload);
      const outboundKey = `${message.agreementId}:${llmResult.recommendedAction}`;

      if (!this.idempotencyService.hasOutbound(outboundKey)) {
        await this.outboundService.sendAgreementResolution(message.payload, llmResult);
        this.idempotencyService.registerOutbound(outboundKey);
        this.logger.info({
          event: "outbound.sent",
          status: "success",
          agreementId: message.agreementId,
          correlationId: message.correlationId,
          messageId: message.messageId,
          attempts: message.attempts,
          channel: "whatsapp"
        });
      }

      this.broker.ack(message.messageId);
      this.logger.info({
        event: "job.processing_succeeded",
        status: "success",
        agreementId: message.agreementId,
        correlationId: message.correlationId,
        messageId: message.messageId,
        attempts: message.attempts
      });
    } catch (error) {
      await this.handleFailure(message, error);
    }
  }

  private async handleFailure(message: AgreementMessage, error: unknown): Promise<void> {
    const sanitizedError = sanitizeError(error);
    const retryReason = this.toRetryReason(message, error, sanitizedError.message);

    this.logger.error({
      event: retryReason.errorCategory === "permanent" ? "job.dead_lettered" : "outbound.failed",
      status: "error",
      agreementId: message.agreementId,
      correlationId: message.correlationId,
      messageId: message.messageId,
      attempts: message.attempts,
      errorCode: sanitizedError.code,
      reason: retryReason.reason
    });

    if (
      retryReason.errorCategory === "transient_exhausted" &&
      message.attempts < message.maxAttempts
    ) {
      const delayMs = calculateBackoffDelayMs(message.attempts);
      this.broker.retry(message, delayMs, retryReason);
      this.logger.info({
        event: "job.retry_scheduled",
        status: "retry_scheduled",
        agreementId: message.agreementId,
        correlationId: message.correlationId,
        messageId: message.messageId,
        attempts: message.attempts,
        errorCode: sanitizedError.code,
        reason: retryReason.reason
      });
      return;
    }

    const finalReason: RetryReason =
      retryReason.errorCategory === "permanent"
        ? retryReason
        : {
            ...retryReason,
            errorCategory: "transient_exhausted"
          };

    this.broker.deadLetter(message, finalReason);
    this.logger.info({
      event: "job.dead_lettered",
      status: "dead_lettered",
      agreementId: message.agreementId,
      correlationId: message.correlationId,
      messageId: message.messageId,
      attempts: message.attempts,
      errorCode: sanitizedError.code,
      reason: finalReason.reason
    });
  }

  private toRetryReason(
    _message: AgreementMessage,
    error: unknown,
    lastErrorMessage: string
  ): RetryReason {
    if (error instanceof TransientProcessingError) {
      return {
        reason: error.errorCode,
        errorCategory: "transient_exhausted",
        lastErrorMessage
      };
    }

    if (error instanceof PermanentProcessingError) {
      return {
        reason: error.errorCode,
        errorCategory: "permanent",
        lastErrorMessage
      };
    }

    return {
      reason: "TRANSIENT_UNEXPECTED_ERROR",
      errorCategory: "transient_exhausted",
      lastErrorMessage
    };
  }
}
