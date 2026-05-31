export function calculateBackoffDelayMs(attempt: number, baseDelayMs = 25): number {
  const exponential = baseDelayMs * 2 ** Math.max(0, attempt - 1);
  const jitter = Math.floor(baseDelayMs / 2);
  return exponential + jitter;
}
