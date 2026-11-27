import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import api from './api';
import { isRetryableQueueError } from './offlineQueuePolicy';

const DATABASE_NAME = 'transport-offline.db';
const ENCRYPTION_KEY_NAME = 'transport-offline-db-key';
const databasePromise: { current: Promise<SQLite.SQLiteDatabase> | null } = { current: null };

export type OfflineOperation = {
  method: 'post' | 'patch';
  path: string;
  payload: Record<string, string | number | boolean | undefined>;
  file?: { uri: string; name: string; mimeType: string };
  idempotencyKey?: string;
};

export type OfflineQueueCounts = { pending: number; failed: number; lastError?: string };

type QueueEntry = {
  id: string;
  owner_id: string;
  method: 'post' | 'patch';
  path: string;
  payload: string;
  file_base64: string | null;
  file_name: string | null;
  file_mime_type: string | null;
};

async function getDatabase() {
  if (Platform.OS === 'web') throw new Error('The encrypted offline queue is available in native mobile builds only.');
  if (!databasePromise.current) {
    databasePromise.current = (async () => {
      let key = await SecureStore.getItemAsync(ENCRYPTION_KEY_NAME);
      if (!key) {
        const bytes = await Crypto.getRandomBytesAsync(32);
        key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
        await SecureStore.setItemAsync(ENCRYPTION_KEY_NAME, key, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
        });
      }

      const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await database.execAsync(`PRAGMA key = '${key}';`);
      const cipher = await database.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version;');
      if (!cipher?.cipher_version) {
        throw new Error('Encrypted offline submissions require a custom native build with SQLCipher enabled.');
      }
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS offline_queue (
          id TEXT PRIMARY KEY NOT NULL,
          owner_id TEXT NOT NULL,
          method TEXT NOT NULL CHECK (method IN ('post', 'patch')),
          path TEXT NOT NULL,
          payload TEXT NOT NULL,
          file_base64 TEXT,
          file_name TEXT,
          file_mime_type TEXT,
          status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'failed')),
          last_error TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS offline_queue_owner_status
          ON offline_queue(owner_id, status, created_at);
      `);
      return database;
    })().catch((error: unknown) => {
      databasePromise.current = null;
      throw error;
    });
  }
  return databasePromise.current;
}

export async function enqueueOfflineOperation(ownerId: string, operation: OfflineOperation) {
  const database = await getDatabase();
  const id = operation.idempotencyKey || Crypto.randomUUID();
  let fileBase64: string | null = null;
  if (operation.file) {
    fileBase64 = await new File(operation.file.uri).base64();
  }
  await database.runAsync(
    `INSERT INTO offline_queue
      (id, owner_id, method, path, payload, file_base64, file_name, file_mime_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    ownerId,
    operation.method,
    operation.path,
    JSON.stringify(operation.payload),
    fileBase64,
    operation.file?.name ?? null,
    operation.file?.mimeType ?? null,
    new Date().toISOString()
  );
}

export async function getOfflineQueueCounts(ownerId: string): Promise<OfflineQueueCounts> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ status: string; count: number }>(
    'SELECT status, COUNT(*) AS count FROM offline_queue WHERE owner_id = ? GROUP BY status',
    ownerId
  );
  const failedItem = await database.getFirstAsync<{ last_error: string | null }>(
    `SELECT last_error FROM offline_queue
     WHERE owner_id = ? AND status = 'failed' ORDER BY created_at DESC LIMIT 1`,
    ownerId
  );
  return {
    pending: rows.find((row) => row.status === 'queued')?.count || 0,
    failed: rows.find((row) => row.status === 'failed')?.count || 0,
    lastError: failedItem?.last_error || undefined,
  };
}

function decodeBase64(value: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = new Uint8Array(Math.floor((value.length * 3) / 4));
  let bits = 0;
  let buffer = 0;
  let offset = 0;
  for (const character of value) {
    if (character === '=') break;
    const digit = alphabet.indexOf(character);
    if (digit < 0) continue;
    buffer = (buffer << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset] = (buffer >> bits) & 0xff;
      offset += 1;
      buffer &= (1 << bits) - 1;
    }
  }
  return bytes.subarray(0, offset);
}

async function send(entry: QueueEntry) {
  const payload = JSON.parse(entry.payload) as Record<string, string | number | boolean | undefined>;
  const idempotencyKey = entry.id;
  if (entry.file_base64) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (value !== undefined) formData.append(key, String(value));
    }
    const imageBytes = decodeBase64(entry.file_base64);
    const imageBlob = new Blob([imageBytes.slice().buffer], { type: entry.file_mime_type || 'image/jpeg' });
    formData.append('proof', imageBlob, entry.file_name || 'advance-proof.jpg');
    await api.request({
      method: entry.method,
      url: entry.path,
      data: formData,
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    return;
  }
  await api.request({
    method: entry.method,
    url: entry.path,
    data: payload,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export async function syncOfflineQueue(ownerId: string) {
  const database = await getDatabase();
  const entries = await database.getAllAsync<QueueEntry>(
    `SELECT id, owner_id, method, path, payload, file_base64, file_name, file_mime_type
     FROM offline_queue WHERE owner_id = ? AND status = 'queued' ORDER BY created_at ASC`,
    ownerId
  );
  for (const entry of entries) {
    try {
      await send(entry);
      await database.runAsync('DELETE FROM offline_queue WHERE id = ? AND owner_id = ?', entry.id, ownerId);
    } catch (error) {
      if (isRetryableQueueError(error)) {
        await database.runAsync(
          'UPDATE offline_queue SET last_error = ? WHERE id = ? AND owner_id = ?',
          error instanceof Error ? error.message : String(error),
          entry.id,
          ownerId
        );
        break;
      }
      await database.runAsync(
        'UPDATE offline_queue SET status = ?, last_error = ? WHERE id = ? AND owner_id = ?',
        'failed',
        error instanceof Error ? error.message : String(error),
        entry.id,
        ownerId
      );
    }
  }
}

export async function retryFailedOfflineOperations(ownerId: string) {
  const database = await getDatabase();
  await database.runAsync(
    "UPDATE offline_queue SET status = 'queued', last_error = NULL WHERE owner_id = ? AND status = 'failed'",
    ownerId
  );
}

export async function removeOfflineOperation(ownerId: string, idempotencyKey: string) {
  const database = await getDatabase();
  await database.runAsync(
    'DELETE FROM offline_queue WHERE id = ? AND owner_id = ?',
    idempotencyKey,
    ownerId
  );
}

export async function discardFailedOfflineOperations(ownerId: string) {
  const database = await getDatabase();
  await database.runAsync(
    "DELETE FROM offline_queue WHERE owner_id = ? AND status = 'failed'",
    ownerId
  );
}

