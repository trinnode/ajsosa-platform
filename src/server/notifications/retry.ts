export const EMAIL_MAX_ATTEMPTS = 8;
export const EMAIL_RETRY_BASE_MS = 30_000;
export const EMAIL_RETRY_MAX_MS = 6 * 60 * 60 * 1000;

export function resolveEmailRetry(attempt: number, now = new Date()) {
  if (!Number.isInteger(attempt) || attempt < 1) throw new Error("INVALID_EMAIL_ATTEMPT");
  const terminal = attempt >= EMAIL_MAX_ATTEMPTS;
  const delayMs = Math.min(EMAIL_RETRY_MAX_MS, EMAIL_RETRY_BASE_MS * (2 ** Math.min(attempt - 1, 10)));
  return {
    status: terminal ? "DEAD" as const : "FAILED" as const,
    nextAttemptAt: new Date(now.getTime() + delayMs),
    terminal,
  };
}
