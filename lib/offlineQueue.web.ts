import type { OfflineOperation, OfflineQueueCounts } from './offlineQueueTypes';

const unavailableMessage = 'The encrypted offline queue is available in native mobile builds only.';

export type { OfflineOperation, OfflineQueueCounts } from './offlineQueueTypes';

function throwUnavailable(): never {
  throw new Error(unavailableMessage);
}

export async function enqueueOfflineOperation(_ownerId: string, _operation: OfflineOperation): Promise<void> {
  throwUnavailable();
}

export async function getOfflineQueueCounts(_ownerId: string): Promise<OfflineQueueCounts> {
  throwUnavailable();
}

export async function syncOfflineQueue(_ownerId: string): Promise<void> {
  throwUnavailable();
}

export async function retryFailedOfflineOperations(_ownerId: string): Promise<void> {
  throwUnavailable();
}

export async function removeOfflineOperation(_ownerId: string, _idempotencyKey: string): Promise<void> {
  throwUnavailable();
}

export async function discardFailedOfflineOperations(_ownerId: string): Promise<void> {
  throwUnavailable();
}
