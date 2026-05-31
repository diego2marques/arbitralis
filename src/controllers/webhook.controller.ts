import type { Request, Response } from "express";
import { AppError } from "../errors/AppError";
import type { Broker } from "../queues/broker.interface";
import type { AgreementMessage } from "../queues/agreementJob.types";
import type { IdempotencyService } from "../services/idempotency.service";
import type { Logger } from "../utils/logger";
import { createCorrelationId, createMessageId } from "../utils/correlationId";
import { agreementPayloadSchema } from "../validators/agreementPayload.schema";
import type { WebhookAuthService } from "../services/webhookAuth.service";

const MAX_ATTEMPTS = 3;
const PAYLOAD_VERSION = "1.0";

export class WebhookController {
  public constructor(
    private readonly broker: Broker,
    private readonly idempotencyService: IdempotencyService,
    private readonly authService: WebhookAuthService,
    private readonly logger: Logger,
    private readonly maxPayloadBytes: number
  ) {}

  public receiveAgreement = (request: Request, response: Response): void => {
    const rawBody = request.rawBody ?? "";

    if (Buffer.byteLength(rawBody, "utf8") > this.maxPayloadBytes) {
      throw new AppError(413, "PAYLOAD_TOO_LARGE", "Payload too large");
    }

    if (!this.authService.authenticate(request.headers, rawBody)) {
      throw new AppError(401, "WEBHOOK_UNAUTHORIZED", "Webhook authentication failed");
    }

    const parsed = agreementPayloadSchema.safeParse(request.body);

    if (!parsed.success) {
      throw new AppError(
        400,
        "INVALID_PAYLOAD",
        "Payload invalido",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      );
    }

    const payload = parsed.data;
    const inboundMessageIdHeader = request.header("x-message-id");
    const idempotencyKey = inboundMessageIdHeader || payload.agreementId;
    const correlationId = createCorrelationId();
    const messageId = createMessageId();
    const duplicate = this.idempotencyService.registerInbound({
      idempotencyKey,
      agreementId: payload.agreementId,
      correlationId,
      messageId
    });

    this.logger.info({
      event: "webhook.received",
      status: "received",
      agreementId: payload.agreementId,
      correlationId: duplicate?.correlationId ?? correlationId,
      messageId: duplicate?.messageId ?? messageId
    });

    if (duplicate) {
      response.status(202).json({
        status: "accepted",
        correlationId: duplicate.correlationId,
        messageId: duplicate.messageId,
        message: "Acordo recebido e enviado para processamento assincrono"
      });
      return;
    }

    const message: AgreementMessage = {
      messageId,
      correlationId,
      agreementId: payload.agreementId,
      payload,
      attempts: 0,
      maxAttempts: MAX_ATTEMPTS,
      payloadVersion: PAYLOAD_VERSION,
      createdAt: new Date().toISOString(),
      headers: {
        ...(inboundMessageIdHeader ? { externalMessageId: inboundMessageIdHeader } : {})
      }
    };

    this.broker.enqueue(message);
    this.logger.info({
      event: "job.enqueued",
      status: "accepted",
      agreementId: payload.agreementId,
      correlationId,
      messageId
    });

    response.status(202).json({
      status: "accepted",
      correlationId,
      messageId,
      message: "Acordo recebido e enviado para processamento assincrono"
    });
  };
}
