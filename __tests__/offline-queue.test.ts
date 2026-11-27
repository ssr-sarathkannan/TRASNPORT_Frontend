import { beforeEach, describe, expect, it, jest } from '@jest/globals';

var mockRows: Array<Record<string, unknown>> = [];
var mockApiRequest = jest.fn<(...args: unknown[]) => Promise<unknown>>();
var mockDatabase: Record<string, (...args: unknown[]) => Promise<unknown>>;

jest.mock('expo-crypto', () => ({
  randomUUID: () => 'queued-operation-id',
  getRandomBytesAsync: async () => new Uint8Array(32),
}));
jest.mock('expo-file-system', () => ({
  File: class {
    async base64() {
      return 'c2FtcGxlLWltYWdl';
    }
  },
}));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'after-first-unlock',
  getItemAsync: async () => 'stored-encryption-key',
  setItemAsync: async () => undefined,
}));
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => mockDatabase,
}));
jest.mock('../lib/api', () => ({
  __esModule: true,
  default: { request: (...args: unknown[]) => mockApiRequest(...args) },
}));

import {
  enqueueOfflineOperation,
  getOfflineQueueCounts,
  retryFailedOfflineOperations,
  syncOfflineQueue,
} from '../lib/offlineQueue';

describe('encrypted offline request queue', () => {
  beforeEach(() => {
    mockRows.length = 0;
    mockApiRequest.mockReset();
    mockApiRequest.mockResolvedValue({});
    mockDatabase = {
      execAsync: async () => undefined,
      runAsync: async (sql: unknown, ...values: unknown[]) => {
        const query = String(sql);
        if (query.startsWith('INSERT INTO offline_queue')) {
          const [id, owner_id, method, path, payload, file_base64, file_name, file_mime_type] = values;
          mockRows.push({
            id, owner_id, method, path, payload, file_base64, file_name, file_mime_type,
            status: 'queued',
            last_error: null,
            created_at: new Date().toISOString(),
          });
        } else if (query.startsWith('DELETE FROM offline_queue WHERE id')) {
          mockRows = mockRows.filter((row) => row.id !== values[0] || row.owner_id !== values[1]);
        } else if (query.includes("SET status = 'queued'")) {
          mockRows.forEach((row) => {
            if (row.owner_id === values[0] && row.status === 'failed') {
              row.status = 'queued';
              row.last_error = null;
            }
          });
        } else if (query.includes("SET status = ?, last_error = ?")) {
          const row = mockRows.find((candidate) => candidate.id === values[2] && candidate.owner_id === values[3]);
          if (row) {
            row.status = values[0];
            row.last_error = values[1];
          }
        } else if (query.includes('SET last_error = ?')) {
          const row = mockRows.find((candidate) => candidate.id === values[1] && candidate.owner_id === values[2]);
          if (row) row.last_error = values[0];
        }
        return undefined;
      },
      getAllAsync: async (sql: unknown, ownerId: unknown) => {
        const query = String(sql);
        const ownedRows = mockRows.filter((row) => row.owner_id === ownerId);
        if (query.includes('GROUP BY status')) {
          return [...new Set(ownedRows.map((row) => row.status))].map((status) => ({
            status,
            count: ownedRows.filter((row) => row.status === status).length,
          }));
        }
        return ownedRows.filter((row) => row.status === 'queued');
      },
      getFirstAsync: async (sql: unknown, ownerId: unknown) => {
        if (String(sql).includes('cipher_version')) return { cipher_version: '4.9.0' };
        const row = mockRows.find((candidate) => candidate.owner_id === ownerId && candidate.status === 'failed');
        return row ? { last_error: row.last_error } : null;
      },
    };
  });

  it('keeps operations owner-scoped and syncs them with their idempotency key', async () => {
    await enqueueOfflineOperation('driver-a', {
      method: 'post',
      path: '/vehicle-assignments/assignment-a/trip-sheets',
      payload: { startOdometer: 100, endOdometer: 125 },
      idempotencyKey: 'trip-key-a',
    });

    await syncOfflineQueue('driver-b');
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect((await getOfflineQueueCounts('driver-a')).pending).toBe(1);

    await syncOfflineQueue('driver-a');
    expect(mockApiRequest).toHaveBeenCalledWith(expect.objectContaining({
      method: 'post',
      url: '/vehicle-assignments/assignment-a/trip-sheets',
      headers: { 'Idempotency-Key': 'trip-key-a' },
    }));
    expect(await getOfflineQueueCounts('driver-a')).toMatchObject({ pending: 0, failed: 0 });
  });

  it('keeps image data in the encrypted database queue and marks validation errors failed', async () => {
    await enqueueOfflineOperation('driver-a', {
      method: 'post',
      path: '/advance-requests',
      payload: { assignmentId: 'assignment-a' },
      file: { uri: 'file:///proof.jpg', name: 'proof.jpg', mimeType: 'image/jpeg' },
      idempotencyKey: 'advance-key-a',
    });
    expect(mockRows[0].file_base64).toBe('c2FtcGxlLWltYWdl');

    mockApiRequest.mockImplementationOnce(async () => {
      throw Object.assign(new Error('Invalid amount'), { status: 400 });
    });
    await syncOfflineQueue('driver-a');
    expect(await getOfflineQueueCounts('driver-a')).toMatchObject({ pending: 0, failed: 1 });
    await syncOfflineQueue('driver-a');
    expect(mockApiRequest).toHaveBeenCalledTimes(1);

    await retryFailedOfflineOperations('driver-a');
    mockApiRequest.mockResolvedValue({});
    await syncOfflineQueue('driver-a');
    expect(await getOfflineQueueCounts('driver-a')).toMatchObject({ pending: 0, failed: 0 });
  });
});
