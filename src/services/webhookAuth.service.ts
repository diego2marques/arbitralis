import { createHmac, timingSafeEqual } from "crypto";

export type WebhookAuthConfig = {
  sharedToken?: string;
  hmacSecret?: string;
};

export class WebhookAuthService {
  public constructor(private readonly config: WebhookAuthConfig) {}

  public authenticate(headers: Record<string, string | string[] | undefined>, rawBody: string): boolean {
    if (this.config.sharedToken) {
      const headerToken = headers["x-webhook-token"];
      return headerToken === this.config.sharedToken;
    }

    if (this.config.hmacSecret) {
      const providedSignature = headers["x-webhook-signature"];

      if (typeof providedSignature !== "string") {
        return false;
      }

      const expectedSignature = createHmac("sha256", this.config.hmacSecret)
        .update(rawBody)
        .digest("hex");

      const providedBuffer = Buffer.from(providedSignature);
      const expectedBuffer = Buffer.from(expectedSignature);

      if (providedBuffer.length !== expectedBuffer.length) {
        return false;
      }

      return timingSafeEqual(providedBuffer, expectedBuffer);
    }

    return false;
  }
}
