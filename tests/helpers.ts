import type { AgreementWebhookPayload } from "../src/validators/agreementPayload.schema";

export function createValidPayload(
  agreementId = "agr_123"
): AgreementWebhookPayload {
  return {
    agreementId,
    customer: {
      name: "Joao da Silva",
      document: "12345678900",
      phone: "+5535999999999"
    },
    case: {
      type: "extrajudicial_agreement",
      description: "Cliente deseja renegociar divida.",
      amount: 2500.75,
      currency: "BRL"
    }
  };
}
