  import { useEffect } from 'react';
import { Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { AuthProvider, useAuth } from '../auth/AuthProvider';
import { HeaderProfileButton, NavigationBar } from '../components/NavigationBar';
import { ActionButton, Card, Heading, Loading, Notice, Screen } from '../components/ui';
import { COLORS } from '../lib/constants';
import { NotificationProvider, useNotifications } from '../auth/NotificationProvider';
import { OfflineQueueProvider } from '../auth/OfflineQueueProvider';

function HeaderNotificationButton() {
  const { unread } = useNotifications();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `${unread} unread notifications` : 'Open notifications'}
      hitSlop={8}
      onPress={() => router.push('/notifications')}
      style={{ minWidth: 38, minHeight: 38, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: COLORS.ink, fontSize: 18 }}>🔔</Text>
      {unread ? (
        <View style={{ position: 'absolute', right: 0, top: 1, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: COLORS.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
          <Text style={{ color: 'white', fontSize: 9, fontWeight: '900' }}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function RouteGate() {
  const { user, initializing, bootstrapError, retrySession } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const showNavigation = Boolean(
    user &&
    !user.mustChangePassword &&
    pathname !== '/login' &&
    pathname !== '/change-password' &&
    !pathname.startsWith('/trip-sheets/')
  );

  useEffect(() => {
    if (initializing) return;
    if (!user && pathname !== '/login') router.replace('/login');
    else if (user && pathname === '/login') router.replace(user.mustChangePassword ? '/change-password' : '/');
    else if (user?.mustChangePassword && pathname !== '/change-password') router.replace('/change-password');
    else if (user && (
      ['/fleet'].includes(pathname) ||
      (pathname === '/service-history' && !user.canApproveTransport) ||
      (['/assignments', '/people'].includes(pathname) && !user.canApproveTransport) ||
      (pathname.startsWith('/drivers/') && !user.canApproveTransport) ||
      pathname.startsWith('/vehicles/')
    ) &&
      user.role !== 'admin' && user.role !== 'transport_officer') router.replace('/');
    else if (user && pathname === '/attendance' &&
      user.role !== 'admin' && user.role !== 'transport_officer' && user.role !== 'driver') router.replace('/');
    else if (user && pathname === '/advances' && user.role !== 'admin' && user.role !== 'driver' && !user.canApproveTransport) router.replace('/');
    else if (user && pathname === '/trips' && user.role !== 'driver') router.replace('/');
    else if (user && pathname === '/requests' && user.role !== 'transport_user') router.replace('/');
  }, [initializing, pathname, router, user]);

  if (initializing) return <Loading label="Restoring your secure session..." />;
  if (!user && bootstrapError) {
    return (
      <Screen>
        <Card>
          <Heading
            title="Restoring your session"
            subtitle="We couldn't verify your saved sign-in. Check your connection and try again."
          />
          <Notice>{bootstrapError}</Notice>
          <ActionButton title="Try again" onPress={() => void retrySession()} />
        </Card>
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.paper },
          headerTintColor: COLORS.ink,
          headerTitleAlign: 'center',
          headerTitleStyle: { fontSize: 17, fontWeight: '800' },
          headerShadowVisible: false,
          headerRight: () => (
            user && !user.mustChangePassword && pathname !== '/profile'
              ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><HeaderNotificationButton /><HeaderProfileButton /></View>
              : null
          ),
          contentStyle: { backgroundColor: COLORS.canvas },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Transport' }} />
        <Stack.Screen name="login" options={{ title: 'Sign in', headerShown: false }} />
        <Stack.Screen name="change-password" options={{ title: 'Change password', headerBackVisible: false, headerRight: () => null }} />
        <Stack.Screen name="fleet" options={{ title: 'Fleet' }} />
        <Stack.Screen name="vehicles/[id]" options={{ title: 'Vehicle details' }} />
        <Stack.Screen name="trips" options={{ title: 'My trips' }} />
        <Stack.Screen name="requests" options={{ title: 'Vehicle requests' }} />
        <Stack.Screen name="assignments" options={{ title: 'Assignments' }} />
        <Stack.Screen name="trip-sheets/[assignmentId]" options={{ title: 'Trip-sheet history' }} />
        <Stack.Screen name="service-history" options={{ title: 'Service history' }} />
        <Stack.Screen name="people" options={{ title: 'People' }} />
        <Stack.Screen name="attendance" options={{ title: 'Attendance & leave' }} />
        <Stack.Screen name="advances" options={{ title: 'Trip advances' }} />
        <Stack.Screen name="drivers/[id]" options={{ title: 'Driver details' }} />
        <Stack.Screen name="profile" options={{ title: 'My profile' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      </Stack>
      {showNavigation && user ? <NavigationBar role={user.role} canApproveTransport={user.canApproveTransport} /> : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <OfflineQueueProvider>
        <NotificationProvider>
          <RouteGate />
        </NotificationProvider>
      </OfflineQueueProvider>
    </AuthProvider>
  );
}
