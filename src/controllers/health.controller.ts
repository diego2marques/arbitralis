import type { Request, Response } from "express";
import type { Broker } from "../queues/broker.interface";
import type { Logger } from "../utils/logger";

export class HealthController {
  public constructor(
    private readonly broker: Broker,
    private readonly logger: Logger
  ) {}

  public getHealth = (_request: Request, response: Response): void => {
    const stats = this.broker.stats();
    const alerts: Array<{ type: string; message: string }> = [];
    let status = "ok";

    if (stats.deadLetter > 0) {
      status = "degraded";
      alerts.push({
        type: "DLQ_NOT_EMPTY",
        message: "Existem mensagens na Dead Letter Queue. O time tecnico deve ser notificado."
      });
      this.logger.info({
        event: "health.dlq_alert",
        status: "degraded"
      });
    }

    response.json({
      status,
      queue: stats,
      alerts
    });
  };
}
