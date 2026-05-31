import "./consumer.test";
import "./dlq.test";
import "./health.test";
import "./idempotency.test";
import "./pii-logging.test";
import "./queue.test";
import "./retry.test";
import "./webhook-auth.test";
import "./webhook.test";
import { runAllTests } from "./testkit";

void runAllTests();
