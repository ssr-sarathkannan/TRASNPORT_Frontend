import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { router } from 'expo-router';
import api from '../lib/api';
import type { AppNotification } from '../lib/types';
import { useAuth } from './AuthProvider';
import { registerPushNotifications, subscribeToNotificationEvents } from './notificationRuntime';

type NotificationValue = {
  notifications: AppNotification[];
  unread: number;
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

const NotificationContext = createContext<NotificationValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await api.get<{ data: AppNotification[]; unread: number }>('/notifications', {
        params: { limit: 20 },
      });
      setNotifications(data.data);
      setUnread(data.unread);
    } catch {
      // Preserve the last known notification state when the server is temporarily unavailable.
    }
  }, [user]);

  const markRead = useCallback(async (id: string) => {
    const { data } = await api.patch<{ data: AppNotification; alreadyRead: boolean }>(`/notifications/${id}/read`);
    setNotifications((current) => current.map((item) => item._id === id
      ? { ...item, readAt: data.data.readAt || new Date().toISOString() }
      : item));
    if (!data.alreadyRead) setUnread((current) => Math.max(current - 1, 0));
  }, []);

  const markAllRead = useCallback(async () => {
    await api.patch('/notifications/read-all');
    setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
    setUnread(0);
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnread(0);
      return;
    }
    void refreshNotifications();
    const interval = setInterval(() => void refreshNotifications(), 15000);

    let active = true;
    let pushToken: string | null = null;
    let unsubscribeFromNotifications = () => {};
    void registerPushNotifications()
      .then(async (token) => {
        if (!active) return;
        pushToken = token?.token || null;
        if (token) {
          await api.post('/notifications/push-token', token);
        }
      })
      .catch((error: unknown) => {
        console.warn('Unable to register this device for push notifications.', error);
      });

    void subscribeToNotificationEvents(
      () => void refreshNotifications(),
      (data) => {
        const route = data?.route;
        if (typeof route !== 'string') return;
        const mobileRoute = route === '/vehicle-assignments'
          ? '/assignments'
          : route === '/trip-sheets'
            ? '/trips'
            : route === '/vehicle-requests'
              ? '/requests'
              : route;
        router.push(mobileRoute as never);
      }
    ).then((unsubscribe) => {
      if (active) unsubscribeFromNotifications = unsubscribe;
      else unsubscribe();
    }).catch((error: unknown) => {
      console.warn('Unable to start notification listeners.', error);
    });

    return () => {
      active = false;
      clearInterval(interval);
      unsubscribeFromNotifications();
      if (pushToken) void api.delete('/notifications/push-token', { data: { token: pushToken } });
    };
  }, [refreshNotifications, user]);

  const value = useMemo(
    () => ({ notifications, unread, refreshNotifications, markRead, markAllRead }),
    [notifications, unread, refreshNotifications, markRead, markAllRead]
  );
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const value = useContext(NotificationContext);
  if (!value) throw new Error('useNotifications must be used inside NotificationProvider');
  return value;
}
