export type AcceptedInboundRecord = {
  idempotencyKey: string;
  correlationId: string;
  messageId: string;
  agreementId: string;
};

export class IdempotencyService {
  private readonly inbound = new Map<string, AcceptedInboundRecord>();
  private readonly outbound = new Set<string>();

  public registerInbound(record: AcceptedInboundRecord): AcceptedInboundRecord | null {
    const existing = this.inbound.get(record.idempotencyKey);

    if (existing) {
      return existing;
    }

    this.inbound.set(record.idempotencyKey, record);
    return null;
  }

  public hasOutbound(effectKey: string): boolean {
    return this.outbound.has(effectKey);
  }

  public registerOutbound(effectKey: string): void {
    this.outbound.add(effectKey);
  }
}
