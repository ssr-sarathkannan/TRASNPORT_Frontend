import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useNotifications } from '../auth/NotificationProvider';
import { ActionButton, Card, Heading, Notice, Screen, SmallText } from '../components/ui';
import { COLORS } from '../lib/constants';
import { getErrorMessage } from '../lib/api';

export default function NotificationsScreen() {
  const { notifications, unread, refreshNotifications, markRead, markAllRead } = useNotifications();
  const [error, setError] = useState('');

  const openNotification = async (id: string, route?: string) => {
    setError('');
    try {
      await markRead(id);
    } catch (openError) {
      setError(getErrorMessage(openError));
      if (
        typeof openError === 'object' &&
        openError !== null &&
        'status' in openError &&
        openError.status === 404
      ) {
        void refreshNotifications();
      }
      return;
    }
    if (!route) return;
    const mobileRoute = route === '/vehicle-assignments'
      ? '/assignments'
      : route === '/trip-sheets'
        ? '/trips'
        : route === '/vehicle-requests'
          ? '/requests'
          : route;
    router.push(mobileRoute as never);
  };

  return (
    <Screen refreshing={false} onRefresh={() => void refreshNotifications()}>
      <Heading title="Notifications" subtitle={`${unread} unread update${unread === 1 ? '' : 's'}.`} />
      {error ? <Notice>{error}</Notice> : null}
      {unread ? <ActionButton title="Mark all as read" secondary onPress={() => void markAllRead()} /> : null}
      {notifications.length === 0 ? <Card><SmallText>No notifications yet.</SmallText></Card> : null}
      {notifications.map((item) => (
        <Pressable
          key={item._id}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.body}`}
          onPress={() => void openNotification(item._id, item.data?.route)}
        >
          <Card>
            <View style={styles.row}>
              <View style={[styles.dot, item.readAt ? styles.read : styles.unread]} />
              <View style={styles.content}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
                {item.createdAt ? <SmallText>{new Date(item.createdAt).toLocaleString()}</SmallText> : null}
              </View>
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 5 },
  unread: { backgroundColor: COLORS.red },
  read: { backgroundColor: COLORS.line },
  content: { flex: 1, gap: 5 },
  title: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
  body: { color: COLORS.muted, fontSize: 13, lineHeight: 18 },
});
