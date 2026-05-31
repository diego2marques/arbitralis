import { Router } from "express";
import type { WebhookController } from "../controllers/webhook.controller";

export function createWebhookRoutes(controller: WebhookController): Router {
  const router = Router();
  router.post("/webhook/acordos", controller.receiveAgreement);
  return router;
}
