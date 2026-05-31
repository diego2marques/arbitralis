import { z } from "zod";

export const agreementPayloadSchema = z.object({
  agreementId: z.string().min(1),
  customer: z.object({
    name: z.string().min(1),
    document: z.string().min(1),
    phone: z.string().min(1)
  }),
  case: z.object({
    type: z.literal("extrajudicial_agreement"),
    description: z.string().min(1),
    amount: z.number().gt(0),
    currency: z.literal("BRL")
  })
});

export type AgreementWebhookPayload = z.infer<typeof agreementPayloadSchema>;
