import type { AppNotification } from '../lib/types';

type NotificationData = AppNotification['data'];

export async function registerPushNotifications(): Promise<null> {
  return null;
}

export async function subscribeToNotificationEvents(
  _onReceived: () => void,
  _onResponse: (data: NotificationData) => void
): Promise<() => void> {
  return () => {};
}
