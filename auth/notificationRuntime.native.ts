import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import type { AppNotification } from '../lib/types';

type NotificationData = AppNotification['data'];

function isExpoGoRuntime() {
  return isRunningInExpoGo() ||
    Constants.appOwnership === 'expo' ||
    typeof Constants.expoVersion === 'string';
}

export async function registerPushNotifications(): Promise<{ token: string; platform: 'android' | 'ios' } | null> {
  if (isExpoGoRuntime()) return null;

  const Notifications = await import('expo-notifications');
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync('transport', {
        name: 'Transport updates',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    } catch (error) {
      console.warn(
        'Unable to configure the Android notification channel. Push notifications may use the system default channel; rebuild the development client if this continues.',
        error
      );
    }
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  const { status } = existingStatus === 'granted'
    ? { status: existingStatus }
    : await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const tokenResult = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  return {
    token: tokenResult.data,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
  };
}

export async function subscribeToNotificationEvents(
  onReceived: () => void,
  onResponse: (data: NotificationData) => void
): Promise<() => void> {
  if (isExpoGoRuntime()) return () => {};

  const Notifications = await import('expo-notifications');
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  const receivedSubscription = Notifications.addNotificationReceivedListener(onReceived);
  const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    onResponse(response.notification.request.content.data);
  });

  return () => {
    receivedSubscription.remove();
    responseSubscription.remove();
  };
}
