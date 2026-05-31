export type LogLevel = "info" | "error";

export type LogEntry = {
  level: LogLevel;
  event: string;
  timestamp: string;
  agreementId?: string;
  correlationId?: string;
  messageId?: string;
  attempts?: number;
  status?: string;
  errorCode?: string;
  channel?: string;
  reason?: string;
  [key: string]: unknown;
};

const FORBIDDEN_KEYS = new Set([
  "name",
  "document",
  "cpf",
  "phone",
  "payload",
  "originalPayload",
  "description",
  "customer",
  "case"
]);

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (typeof value === "object" && value !== null) {
    const sanitized: Record<string, unknown> = {};

    for (const [key, nestedValue] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        continue;
      }

      sanitized[key] = sanitizeValue(nestedValue);
    }

    return sanitized;
  }

  return value;
}

export class Logger {
  private readonly entries: LogEntry[] = [];

  public info(entry: Omit<LogEntry, "level" | "timestamp">): void {
    this.write("info", entry);
  }

  public error(entry: Omit<LogEntry, "level" | "timestamp">): void {
    this.write("error", entry);
  }

  public getEntries(): LogEntry[] {
    return [...this.entries];
  }

  public clear(): void {
    this.entries.length = 0;
  }

  private write(level: LogLevel, entry: Omit<LogEntry, "level" | "timestamp">): void {
    const sanitized = sanitizeValue(entry) as Omit<LogEntry, "level" | "timestamp">;
    const event = typeof sanitized.event === "string" ? sanitized.event : "unknown";
    const logEntry: LogEntry = {
      level,
      timestamp: new Date().toISOString(),
      event,
      ...sanitized
    };

    this.entries.push(logEntry);
    this.print(logEntry);
  }

  private print(entry: LogEntry): void {
    const serialized = JSON.stringify(entry);

    if (entry.level === "error") {
      process.stderr.write(`${serialized}\n`);
      return;
    }

    process.stdout.write(`${serialized}\n`);
  }
}
