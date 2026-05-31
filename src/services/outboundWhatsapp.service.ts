import { sleep } from "../utils/sleep";
import type { LlmResponse } from "./llm.service";
import { PermanentProcessingError, TransientProcessingError } from "./llm.service";
import type { AgreementWebhookPayload } from "../validators/agreementPayload.schema";

export class OutboundWhatsappService {
  public constructor(private readonly delayMs = 1) {}

  public async sendAgreementResolution(
    payload: AgreementWebhookPayload,
    _resolution: LlmResponse
  ): Promise<void> {
    await sleep(this.delayMs);

    if (payload.agreementId.startsWith("outbound-transient-fail")) {
      throw new TransientProcessingError(
        "Temporary outbound failure",
        "TRANSIENT_OUTBOUND_ERROR"
      );
    }

    if (payload.agreementId.startsWith("outbound-permanent-fail")) {
      throw new PermanentProcessingError(
        "Permanent outbound failure",
        "PERMANENT_BUSINESS_RULE_ERROR"
      );
    }
  }
}
