import { sleep } from "../utils/sleep";
import type { AgreementWebhookPayload } from "../validators/agreementPayload.schema";

export type LlmResponse = {
  resolution: string;
  recommendedAction: "SEND_WHATSAPP_MESSAGE";
};

export class TransientProcessingError extends Error {
  public readonly errorCode: string;

  public constructor(message: string, errorCode: string) {
    super(message);
    this.name = "TransientProcessingError";
    this.errorCode = errorCode;
  }
}

export class PermanentProcessingError extends Error {
  public readonly errorCode: string;

  public constructor(message: string, errorCode: string) {
    super(message);
    this.name = "PermanentProcessingError";
    this.errorCode = errorCode;
  }
}

export type LlmServiceOptions = {
  delayMs?: number;
};

export class LlmService {
  public constructor(private readonly options: LlmServiceOptions = {}) {}

  public async analyzeAgreement(payload: AgreementWebhookPayload): Promise<LlmResponse> {
    await sleep(this.options.delayMs ?? 1);

    if (payload.agreementId.startsWith("llm-transient-fail")) {
      throw new TransientProcessingError(
        "Temporary LLM failure",
        "TRANSIENT_LLM_ERROR"
      );
    }

    if (payload.agreementId.startsWith("llm-permanent-fail")) {
      throw new PermanentProcessingError(
        "Permanent LLM failure",
        "PERMANENT_BUSINESS_RULE_ERROR"
      );
    }

    return {
      resolution: "Proposta de renegociacao gerada com sucesso.",
      recommendedAction: "SEND_WHATSAPP_MESSAGE"
    };
  }
}
