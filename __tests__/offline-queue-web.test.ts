import { describe, expect, it } from '@jest/globals';
import {
  discardFailedOfflineOperations,
  enqueueOfflineOperation,
  getOfflineQueueCounts,
  removeOfflineOperation,
  retryFailedOfflineOperations,
  syncOfflineQueue,
} from '../lib/offlineQueue.web';

describe('web offline queue implementation', () => {
  it('rejects native-only queue operations without loading SQLite', async () => {
    const operations = [
      enqueueOfflineOperation('driver-a', { method: 'post', path: '/requests', payload: {} }),
      getOfflineQueueCounts('driver-a'),
      syncOfflineQueue('driver-a'),
      retryFailedOfflineOperations('driver-a'),
      removeOfflineOperation('driver-a', 'operation-a'),
      discardFailedOfflineOperations('driver-a'),
    ];

    for (const operation of operations) {
      await expect(operation).rejects.toThrow(
        'The encrypted offline queue is available in native mobile builds only.'
      );
    }
  });
});
