import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { router } from 'expo-router';
import NotificationsScreen from '../app/notifications';

let mockNotificationContext: {
  notifications: { _id: string; title: string; body: string; category: 'system'; readAt: null; data: { route: string } }[];
  unread: number;
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
};

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../auth/NotificationProvider', () => ({
  useNotifications: () => mockNotificationContext,
}));
jest.mock('../lib/api', () => ({
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.',
}));
jest.mock('../components/ui', () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    ActionButton: ({ title, onPress }: { title: string; onPress: () => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}>
        <Text>{title}</Text>
      </Pressable>
    ),
    Card: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Heading: ({ title, subtitle }: { title: string; subtitle?: string }) => <View><Text>{title}</Text><Text>{subtitle}</Text></View>,
    Notice: ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="alert">{children}</Text>,
    Screen: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    SmallText: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
  };
});

describe('NotificationsScreen', () => {
  beforeEach(() => {
    mockNotificationContext = {
      notifications: [{
        _id: 'notification-1',
        title: 'Trip update',
        body: 'Your vehicle is ready.',
        category: 'system',
        readAt: null,
        data: { route: '/trips' },
      }],
      unread: 1,
      refreshNotifications: jest.fn(async () => {}),
      markRead: jest.fn(async () => {
        throw Object.assign(new Error('Notification not found'), { status: 404 });
      }),
      markAllRead: jest.fn(async () => {}),
    };
    jest.mocked(router.push).mockClear();
  });

  it('shows a recoverable error instead of an uncaught rejection when a notification is stale', async () => {
    const screen = await render(<NotificationsScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Trip update. Your vehicle is ready.' }));

    await waitFor(() => {
      expect(screen.getByText('Notification not found')).toBeTruthy();
      expect(mockNotificationContext.refreshNotifications).toHaveBeenCalled();
    });
    expect(router.push).not.toHaveBeenCalled();
  });
});
