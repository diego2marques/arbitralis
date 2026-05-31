import express, { type NextFunction, type Request, type Response } from "express";
import { HealthController } from "./controllers/health.controller";
import { WebhookController } from "./controllers/webhook.controller";
import { AppError } from "./errors/AppError";
import { AgreementConsumer } from "./queues/agreement.consumer";
import { InMemoryQueue } from "./queues/inMemoryQueue";
import { IdempotencyService } from "./services/idempotency.service";
import { LlmService } from "./services/llm.service";
import { OutboundWhatsappService } from "./services/outboundWhatsapp.service";
import { WebhookAuthService, type WebhookAuthConfig } from "./services/webhookAuth.service";
import { Logger } from "./utils/logger";
import { createHealthRoutes } from "./routes/health.routes";
import { createWebhookRoutes } from "./routes/webhook.routes";

declare module "express-serve-static-core" {
  interface Request {
    rawBody?: string;
  }
}

export type AppDependencies = {
  logger: Logger;
  queue: InMemoryQueue;
  idempotencyService: IdempotencyService;
  authService: WebhookAuthService;
  llmService: LlmService;
  outboundService: OutboundWhatsappService;
  consumer: AgreementConsumer;
};

export type AppConfig = {
  maxPayloadBytes?: number;
  webhookAuth?: WebhookAuthConfig;
  consumerPollingIntervalMs?: number;
  queueCapacity?: number;
};

export function createApp(config: AppConfig = {}): {
  app: express.Express;
  dependencies: AppDependencies;
} {
  const logger = new Logger();
  const queue = new InMemoryQueue(config.queueCapacity);
  const idempotencyService = new IdempotencyService();
  const authService = new WebhookAuthService(
    config.webhookAuth ?? {
      sharedToken: "dev-token"
    }
  );
  const llmService = new LlmService();
  const outboundService = new OutboundWhatsappService();
  const consumer = new AgreementConsumer(
    queue,
    llmService,
    outboundService,
    idempotencyService,
    logger,
    config.consumerPollingIntervalMs
  );

  const webhookController = new WebhookController(
    queue,
    idempotencyService,
    authService,
    logger,
    config.maxPayloadBytes ?? 1024 * 8
  );
  const healthController = new HealthController(queue, logger);

  const app = express();
  app.use(
    express.json({
      verify: (request, _response, buffer) => {
        (request as Request).rawBody = buffer.toString("utf8");
      }
    })
  );

  app.use(createWebhookRoutes(webhookController));
  app.use(createHealthRoutes(healthController));

  app.use(
    (
      error: unknown,
      _request: Request,
      response: Response,
      _next: NextFunction
    ): void => {
      if (error instanceof AppError) {
        if (error.code === "INVALID_PAYLOAD") {
          response.status(error.statusCode).json({
            status: "error",
            message: error.message,
            errors: error.details
          });
          return;
        }

        response.status(error.statusCode).json({
          status: "error",
          message: error.message
        });
        return;
      }

      response.status(500).json({
        status: "error",
        message: "Internal server error"
      });
    }
  );

  return {
    app,
    dependencies: {
      logger,
      queue,
      idempotencyService,
      authService,
      llmService,
      outboundService,
      consumer
    }
  };
}
