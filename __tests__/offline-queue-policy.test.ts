import { describe, expect, it } from '@jest/globals';
import { isRetryableQueueError } from '../lib/offlineQueuePolicy';

describe('offline queue retry policy', () => {
  it('queues connection failures and transient server responses', () => {
    expect(isRetryableQueueError(new Error('Network unavailable'))).toBe(true);
    expect(isRetryableQueueError({ status: 503 })).toBe(true);
    expect(isRetryableQueueError({ status: 429 })).toBe(true);
  });

  it('does not queue validation, authorization, or conflict responses', () => {
    expect(isRetryableQueueError({ status: 400 })).toBe(false);
    expect(isRetryableQueueError({ status: 403 })).toBe(false);
    expect(isRetryableQueueError({ status: 409 })).toBe(false);
  });
});
