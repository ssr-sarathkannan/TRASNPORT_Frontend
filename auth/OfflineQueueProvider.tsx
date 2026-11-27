import * as Network from 'expo-network';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';
import {
  enqueueOfflineOperation,
  discardFailedOfflineOperations,
  getOfflineQueueCounts,
  removeOfflineOperation,
  retryFailedOfflineOperations,
  syncOfflineQueue,
  type OfflineOperation,
  type OfflineQueueCounts,
} from '../lib/offlineQueue';
import { getErrorMessage } from '../lib/api';
import { useAuth } from './AuthProvider';

type OfflineQueueValue = OfflineQueueCounts & {
  syncing: boolean;
  error: string;
  syncVersion: number;
  enqueue: (operation: OfflineOperation) => Promise<void>;
  complete: (idempotencyKey: string) => Promise<void>;
  syncNow: () => Promise<void>;
  retryFailed: () => Promise<void>;
  discardFailed: () => Promise<void>;
};

const OfflineQueueContext = createContext<OfflineQueueValue | null>(null);

export function OfflineQueueProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const ownerId = user?._id;
  const [counts, setCounts] = useState<OfflineQueueCounts>({ pending: 0, failed: 0 });
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [syncVersion, setSyncVersion] = useState(0);
  const syncingRef = useRef(false);

  const refreshCounts = useCallback(async () => {
    if (!ownerId || Platform.OS === 'web') {
      setCounts({ pending: 0, failed: 0 });
      return;
    }
    setCounts(await getOfflineQueueCounts(ownerId));
  }, [ownerId]);

  const syncNow = useCallback(async () => {
    if (!ownerId || Platform.OS === 'web' || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    setError('');
    try {
      const before = await getOfflineQueueCounts(ownerId);
      await syncOfflineQueue(ownerId);
      const after = await getOfflineQueueCounts(ownerId);
      setCounts(after);
      if (after.pending < before.pending) setSyncVersion((current) => current + 1);
    } catch (syncError) {
      setError(getErrorMessage(syncError));
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [ownerId]);

  const enqueue = useCallback(async (operation: OfflineOperation) => {
    if (!ownerId || Platform.OS === 'web') throw new Error('Offline submissions are available only in the signed-in native mobile app.');
    await enqueueOfflineOperation(ownerId, operation);
    setCounts((current) => ({ ...current, pending: current.pending + 1 }));
    void refreshCounts().catch((countError: unknown) => setError(getErrorMessage(countError)));
  }, [ownerId, refreshCounts]);

  const complete = useCallback(async (idempotencyKey: string) => {
    if (!ownerId || Platform.OS === 'web') return;
    await removeOfflineOperation(ownerId, idempotencyKey);
    await refreshCounts();
  }, [ownerId, refreshCounts]);

  const retryFailed = useCallback(async () => {
    if (!ownerId || Platform.OS === 'web') return;
    await retryFailedOfflineOperations(ownerId);
    await refreshCounts();
    await syncNow();
  }, [ownerId, refreshCounts, syncNow]);

  const discardFailed = useCallback(async () => {
    if (!ownerId || Platform.OS === 'web') return;
    await discardFailedOfflineOperations(ownerId);
    await refreshCounts();
  }, [ownerId, refreshCounts]);

  useEffect(() => {
    let active = true;
    if (!ownerId || Platform.OS === 'web') return undefined;
    const checkConnection = async () => {
      const state = await Network.getNetworkStateAsync();
      if (active && state.isConnected && state.isInternetReachable !== false) await syncNow();
    };
    void refreshCounts().catch((countError: unknown) => setError(getErrorMessage(countError)));
    void checkConnection().catch((networkError: unknown) => setError(getErrorMessage(networkError)));
    const subscription = Network.addNetworkStateListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) void syncNow();
    });
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkConnection().catch((networkError: unknown) => setError(getErrorMessage(networkError)));
    });
    return () => {
      active = false;
      subscription.remove();
      appStateSubscription.remove();
    };
  }, [ownerId, refreshCounts, syncNow]);

  const value = useMemo(
    () => ({ ...counts, syncing, error, syncVersion, enqueue, complete, syncNow, retryFailed, discardFailed }),
    [counts, syncing, error, syncVersion, enqueue, complete, syncNow, retryFailed, discardFailed]
  );
  return <OfflineQueueContext.Provider value={value}>{children}</OfflineQueueContext.Provider>;
}

export function useOfflineQueue() {
  const context = useContext(OfflineQueueContext);
  if (!context) throw new Error('useOfflineQueue must be used inside OfflineQueueProvider');
  return context;
}
