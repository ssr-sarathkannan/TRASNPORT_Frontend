import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../lib/constants';
import {
  driverAvailability,
  driverInitials,
  driverLicenceStatus,
  type DriverLookupState,
} from '../lib/driverPresentation';
import type { Assignment, User } from '../lib/types';
import { StatusBadge, type BadgeTone } from './VehicleVisuals';

const AVAILABILITY: Record<string, { label: string; tone: BadgeTone }> = {
  available: { label: 'Available', tone: 'green' },
  assigned: { label: 'On assignment', tone: 'blue' },
  unavailable: { label: 'Unavailable', tone: 'amber' },
  inactive: { label: 'Inactive', tone: 'slate' },
  checking: { label: 'Checking', tone: 'slate' },
  unknown: { label: 'Status unavailable', tone: 'slate' },
};

const LICENCE: Record<string, { label: string; tone: BadgeTone }> = {
  expired: { label: 'Licence expired', tone: 'red' },
  dueSoon: { label: 'Licence due soon', tone: 'amber' },
  valid: { label: 'Licence valid', tone: 'green' },
  unknown: { label: 'Licence date unavailable', tone: 'slate' },
};

export function DriverAvatar({ name, size = 54 }: { name: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.initials, { fontSize: Math.max(14, size * 0.32) }]}>{driverInitials(name)}</Text>
    </View>
  );
}
     
export function DriverAvailabilityBadge({
  driver,
  assignment,
  availableDriverIds,
  availabilityState,
  assignmentState,
}: {
  driver: User;
  assignment?: Assignment;
  availableDriverIds: Set<string>;
  availabilityState: DriverLookupState;
  assignmentState: DriverLookupState;
}) {
  const badge = AVAILABILITY[
    driverAvailability(driver, assignment, availableDriverIds, availabilityState, assignmentState)
  ];
  return <StatusBadge {...badge} />;
}

export function DriverLicenceBadge({ expiryDate }: { expiryDate?: string }) {
  return <StatusBadge {...LICENCE[driverLicenceStatus(expiryDate)]} />;
}

export function DriverAccountBadge({ isActive }: { isActive?: boolean }) {
  return (
    <StatusBadge
      label={isActive === false ? 'Account inactive' : 'Account active'}
      tone={isActive === false ? 'slate' : 'green'}
    />
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.accent,
    borderWidth: 2,
    borderColor: '#f8e29a',
  },
  initials: { color: COLORS.ink, fontWeight: '900', letterSpacing: 0.4 },
});
