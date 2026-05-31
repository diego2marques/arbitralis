import { createApp } from "./app";

const port = Number(process.env.PORT ?? "3000");
const webhookToken = process.env.WEBHOOK_SHARED_TOKEN ?? "dev-token";

const { app, dependencies } = createApp({
  webhookAuth: {
    sharedToken: webhookToken
  }
});

dependencies.consumer.start();

const server = app.listen(port, () => {
  process.stdout.write(`Server listening on port ${port}\n`);
});

async function shutdown(): Promise<void> {
  server.close();
  await dependencies.consumer.stop();
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
