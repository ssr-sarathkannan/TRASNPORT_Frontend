import { Alert } from 'react-native';
import { ActionButton, Notice } from './ui';
import { useOfflineQueue } from '../auth/OfflineQueueProvider';

export function OfflineQueueStatus() {
  const { pending, failed, lastError, syncing, error, retryFailed, discardFailed, syncNow } = useOfflineQueue();
  if (!pending && !failed && !error) return null;
  return (
    <>
      {error ? <Notice>{error}</Notice> : null}
      {pending ? (
        <>
          <Notice tone="success">
            {pending} offline submission{pending === 1 ? '' : 's'} {syncing ? 'syncing now.' : 'waiting to sync when the connection returns.'}
          </Notice>
          {!syncing ? <ActionButton title="Sync now" secondary onPress={() => void syncNow()} /> : null}
        </>
      ) : null}
      {failed ? (
        <>
          <Notice>
            {failed} queued submission{failed === 1 ? '' : 's'} need attention before they can be retried.
            {lastError ? ` Latest error: ${lastError}` : ''}
          </Notice>
          <ActionButton title="Retry failed submissions" secondary onPress={() => void retryFailed()} />
          <ActionButton
            title="Discard failed submissions"
            secondary
            onPress={() => Alert.alert(
              'Discard failed submissions?',
              'These queued submissions will be permanently removed from this device.',
              [
                { text: 'Keep', style: 'cancel' },
                { text: 'Discard', style: 'destructive', onPress: () => void discardFailed() },
              ]
            )}
          />
        </>
      ) : null}
    </>
  );
}
