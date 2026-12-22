import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLORS } from '../lib/constants';
import type { Role } from '../lib/types';
import { isManager } from '../lib/types';

type IconName = 'home' | 'fleet' | 'assignments' | 'service' | 'people' | 'trips' | 'requests' | 'profile' | 'advance';
type TabDestination = '/' | '/fleet' | '/assignments' | '/service-history' | '/people' | '/trips' | '/requests' | '/profile' | '/advances';

type Tab = {
  href: TabDestination;
  label: string;
  icon: IconName;
};

function tabsForRole(role: Role, canApproveTransport = false): Tab[] {
  if (isManager(role)) {
    return [
      { href: '/', label: 'Home', icon: 'home' },
      { href: '/fleet', label: 'Fleet', icon: 'fleet' },
      { href: '/assignments', label: 'Assign', icon: 'assignments' },
      { href: '/service-history', label: 'Service', icon: 'service' },
      { href: '/people', label: role === 'admin' ? 'People' : 'Drivers', icon: 'people' },
      ...(role === 'admin' || canApproveTransport
        ? [{ href: '/advances' as const, label: 'Advances', icon: 'advance' as const }]
        : []),
    ];
  }

  if (role === 'driver') {
    return [
      { href: '/', label: 'Home', icon: 'home' },
      { href: '/trips', label: 'My trips', icon: 'trips' },
      { href: '/advances', label: 'Advances', icon: 'advance' },
      ...(canApproveTransport ? [
        { href: '/assignments' as const, label: 'Assign', icon: 'assignments' as const },
        { href: '/service-history' as const, label: 'Service', icon: 'service' as const },
        { href: '/people' as const, label: 'Drivers', icon: 'people' as const },
      ] : []),
      { href: '/profile', label: 'Profile', icon: 'profile' },
    ];
  }

  if (role === 'transport_user') {
    return [
      { href: '/', label: 'Home', icon: 'home' },
      { href: '/requests', label: 'Requests', icon: 'requests' },
      ...(canApproveTransport ? [
        { href: '/assignments' as const, label: 'Assign', icon: 'assignments' as const },
        { href: '/service-history' as const, label: 'Service', icon: 'service' as const },
        { href: '/people' as const, label: 'Drivers', icon: 'people' as const },
        { href: '/advances' as const, label: 'Advances', icon: 'advance' as const },
      ] : []),
      { href: '/profile', label: 'Profile', icon: 'profile' },
    ];
  }

  if (role !== 'admin' && role !== 'transport_officer' && role !== 'driver' && canApproveTransport) {
    return [
      { href: '/', label: 'Home', icon: 'home' },
      { href: '/assignments', label: 'Assignments', icon: 'assignments' },
      { href: '/service-history', label: 'Service', icon: 'service' },
      { href: '/people', label: 'Drivers', icon: 'people' },
      { href: '/advances', label: 'Advances', icon: 'advance' },
      { href: '/profile', label: 'Profile', icon: 'profile' },
    ];
  }

  return [
    { href: '/', label: 'Home', icon: 'home' },
    { href: '/profile', label: 'Profile', icon: 'profile' },
  ];
}

function NavigationIcon({ name, color, size = 21 }: { name: IconName; color: string; size?: number }) {
  const common = {
    fill: 'none' as const,
    stroke: color,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth: 1.8,
  };

  let shape;
  switch (name) {
    case 'home':
      shape = <Path d="m3.5 10 8.5-7 8.5 7M5.5 9v12h13V9M9.5 21v-7h5v7" {...common} />;
      break;
    case 'fleet':
      shape = (
        <>
          <Rect x="4" y="3" width="16" height="17" rx="2.5" {...common} />
          <Path d="M4 13h16M8 7h8M7 20v1M17 20v1" {...common} />
          <Circle cx="8" cy="17" r="1" {...common} />
          <Circle cx="16" cy="17" r="1" {...common} />
        </>
      );
      break;
    case 'assignments':
      shape = (
        <>
          <Rect x="5" y="4" width="14" height="17" rx="2" {...common} />
          <Path d="M9 4V3h6v3H9zM8 11h8M8 15h8M8 19h5" {...common} />
        </>
      );
      break;
    case 'service':
      shape = <Path d="M14.8 6.2a5 5 0 0 0-6.9 6.9L3.5 17.5a2.1 2.1 0 0 0 3 3l4.4-4.4a5 5 0 0 0 6.9-6.9l-3.1 3.1-3-3z" {...common} />;
      break;
    case 'people':
      shape = (
        <>
          <Circle cx="9" cy="8" r="3" {...common} />
          <Path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20zM16 5.3a3 3 0 0 1 0 5.8M17 14a4.5 4.5 0 0 1 3.5 4.4V20h-3" {...common} />
        </>
      );
      break;
    case 'trips':
      shape = (
        <>
          <Path d="m3 6.5 6-2.5 6 2.5 6-2.5v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20" {...common} />
          <Circle cx="12" cy="11" r="1.5" {...common} />
        </>
      );
      break;
    case 'requests':
      shape = (
        <>
          <Rect x="3.5" y="5" width="17" height="16" rx="2" {...common} />
          <Path d="M7.5 3v4M16.5 3v4M3.5 9h17M8 13h3M8 17h6" {...common} />
        </>
      );
      break;
    case 'profile':
      shape = (
        <>
          <Circle cx="12" cy="8" r="3.5" {...common} />
          <Path d="M4.5 20a7.5 7.5 0 0 1 15 0z" {...common} />
        </>
      );
      break;
    case 'advance':
      shape = <><Rect x="4" y="5" width="16" height="15" rx="2" {...common} /><Path d="M8 3v4M16 3v4M4 9h16M8 13h3M8 17h8" {...common} /></>;
      break;
  }

  return <Svg width={size} height={size} viewBox="0 0 24 24">{shape}</Svg>;
}

export function HeaderProfileButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open your profile"
      hitSlop={8}
      onPress={() => router.push('/profile')}
      android_ripple={{ color: 'rgba(32, 42, 50, 0.14)', borderless: true }}
      style={({ pressed }) => [styles.profileButton, pressed && styles.headerPressed]}
    >
      <NavigationIcon name="profile" color={COLORS.ink} size={20} />
    </Pressable>
  );
}

export function NavigationBar({ role, canApproveTransport = false }: { role: Role; canApproveTransport?: boolean }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const tabs = tabsForRole(role, canApproveTransport);

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          paddingLeft: Math.max(insets.left, 8),
          paddingRight: Math.max(insets.right, 8),
        },
      ]}
    >
      {tabs.map((tab) => {
        const selected = pathname === tab.href ||
          (tab.href !== '/' && pathname.startsWith(`${tab.href}/`)) ||
          (tab.href === '/people' && pathname.startsWith('/drivers/')) ||
          (tab.href === '/advances' && pathname.startsWith('/advances/')) ||
          (tab.href === '/fleet' && pathname.startsWith('/vehicles/'));

        return (
          <Pressable
            key={tab.href}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => router.replace(tab.href)}
            android_ripple={{ color: 'rgba(32, 42, 50, 0.12)' }}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.selectedTab,
              pressed && styles.tabPressed,
            ]}
          >
            <View style={[styles.iconWrap, selected && styles.selectedIconWrap]}>
              <NavigationIcon name={tab.icon} color={selected ? COLORS.ink : COLORS.muted} />
            </View>
            <Text numberOfLines={1} style={[styles.label, selected && styles.selectedLabel]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 7,
    backgroundColor: COLORS.paper,
    borderTopColor: COLORS.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    shadowColor: '#202a32',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 10,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 55,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 2,
    paddingVertical: 4,
  },
  selectedTab: {
    backgroundColor: '#f5f7fa',
  },
  tabPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.97 }],
  },
  iconWrap: {
    width: 32,
    height: 27,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  selectedIconWrap: {
    backgroundColor: '#f8e9ba',
  },
  label: {
    maxWidth: '100%',
    marginTop: 2,
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
  },
  selectedLabel: {
    color: COLORS.ink,
    fontWeight: '800',
  },
  profileButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    borderRadius: 19,
    backgroundColor: '#f8e9ba',
    overflow: 'hidden',
  },
  headerPressed: {
    opacity: 0.7,
  },
});
