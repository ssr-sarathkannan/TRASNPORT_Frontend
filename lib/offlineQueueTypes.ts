export type OfflineOperation = {
  method: 'post' | 'patch';
  path: string;
  payload: Record<string, string | number | boolean | undefined>;
  file?: { uri: string; name: string; mimeType: string };
  idempotencyKey?: string;
};

export type OfflineQueueCounts = { pending: number; failed: number; lastError?: string };
