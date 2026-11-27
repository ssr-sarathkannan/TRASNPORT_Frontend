import { useCallback, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { getErrorMessage } from '../lib/api';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

function getInitialAppState(state: string | null | undefined): AppStateStatus {
  if (state === 'active' || state === 'background' || state === 'inactive' || state === 'extension' || state === 'unknown') {
    return state;
  }
  return 'active';
}

export function useIdleLogout(authenticated: boolean, logout: () => Promise<void>, onExpired: (message: string) => void) {
  const lastActivity = useRef(Date.now());
  const appState = useRef<AppStateStatus>(getInitialAppState(AppState.currentState));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutRef = useRef(logout);
  const onExpiredRef = useRef(onExpired);

  useEffect(() => {
    logoutRef.current = logout;
    onExpiredRef.current = onExpired;
  }, [logout, onExpired]);

  const stopTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const expire = useCallback(() => {
    stopTimer();
    void logoutRef.current().then(
      () => onExpiredRef.current('You were signed out after 15 minutes of inactivity.'),
      (error: unknown) => onExpiredRef.current(`Automatic sign-out completed, but the server could not be notified: ${getErrorMessage(error)}`)
    );
  }, [stopTimer]);

  const schedule = useCallback(() => {
    stopTimer();
    if (!authenticated || appState.current !== 'active') return;
    const remaining = IDLE_TIMEOUT_MS - (Date.now() - lastActivity.current);
    if (remaining <= 0) {
      expire();
      return;
    }
    timer.current = setTimeout(schedule, remaining);
  }, [authenticated, expire, stopTimer]);

  const recordActivity = useCallback(() => {
    if (!authenticated || appState.current !== 'active') return;
    lastActivity.current = Date.now();
    schedule();
  }, [authenticated, schedule]);

  useEffect(() => {
    if (!authenticated) {
      stopTimer();
      return undefined;
    }
    lastActivity.current = Date.now();
    schedule();
    const subscription = AppState.addEventListener('change', (nextState) => {
      appState.current = nextState;
      if (nextState === 'active') {
        schedule();
      } else {
        stopTimer();
      }
    });
    return () => {
      subscription.remove();
      stopTimer();
    };
  }, [authenticated, schedule, stopTimer]);

  return recordActivity;
}
