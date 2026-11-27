const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

export function isRetryableQueueError(error: unknown) {
  if (typeof error !== 'object' || error === null || !('status' in error)) return true;
  const status = error.status;
  return typeof status !== 'number' || RETRYABLE_STATUSES.has(status);
}
