import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, SmallText } from './ui';
import { DriverAccountBadge, DriverAvatar, DriverAvailabilityBadge, DriverLicenceBadge } from './DriverVisuals';
import { FleetIcon } from './VehicleVisuals';
import { COLORS } from '../lib/constants';
import type { DriverLookupState } from '../lib/driverPresentation';
import type { Assignment, User } from '../lib/types';

function formatDate(value?: string) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DriverCard({
  driver,
  assignment,
  availableDriverIds,
  availabilityState,
  assignmentState,
  onOpen,
  onEdit,
  canEdit = true,
  children,
}: {
  driver: User;
  assignment?: Assignment;
  availableDriverIds: Set<string>;
  availabilityState: DriverLookupState;
  assignmentState: DriverLookupState;
  onOpen: () => void;
  onEdit: () => void;
  canEdit?: boolean;
  children?: ReactNode;
}) {
  const profile = driver.driverProfile;
  const assignedVehicle = assignment && typeof assignment.vehicle !== 'string' ? assignment.vehicle : undefined;

  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View driver profile for ${driver.name}`}
        onPress={onOpen}
        android_ripple={{ color: 'rgba(32, 42, 50, 0.08)' }}
        style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
      >
        <View style={styles.header}>
          <DriverAvatar name={driver.name} />
          <View style={styles.identity}>
            <Text numberOfLines={1} style={styles.name}>{driver.name}</Text>
            <Text style={styles.role}>Driver{profile?.badgeNumber ? ` · Badge ${profile.badgeNumber}` : ''}</Text>
            <Text numberOfLines={1} style={styles.contact}>{driver.phone || 'Phone not recorded'}</Text>
            {driver.email ? <Text numberOfLines={1} style={styles.contact}>{driver.email}</Text> : null}
          </View>
        </View>

        <View style={styles.badges}>
          <DriverAvailabilityBadge
            driver={driver}
            assignment={assignment}
            availableDriverIds={availableDriverIds}
            availabilityState={availabilityState}
            assignmentState={assignmentState}
          />
          <DriverLicenceBadge expiryDate={profile?.licenseExpiry} />
          <DriverAccountBadge isActive={driver.isActive} />
        </View>

        <View style={styles.licence}>
          <Text style={styles.licenceNumber}>{profile?.licenseNumber || 'Licence number not recorded'}</Text>
          <Text style={styles.licenceMeta}>
            {profile?.licenseClass || 'Class not recorded'} · Expires {formatDate(profile?.licenseExpiry)}
          </Text>
        </View>

        {assignedVehicle ? (
          <View style={styles.assignment}>
            <FleetIcon name="driver" color={COLORS.blue} size={17} />
            <View style={styles.assignmentText}>
              <Text style={styles.assignmentTitle}>
                {assignedVehicle.regNo}{assignedVehicle.make || assignedVehicle.model ? ` · ${[assignedVehicle.make, assignedVehicle.model].filter(Boolean).join(' ')}` : ''}
              </Text>
              <Text style={styles.assignmentSubtitle}>{assignment?.purpose || 'Current vehicle assignment'}</Text>
            </View>
          </View>
        ) : assignmentState === 'loading' && driver.isActive !== false ? (
          <SmallText>Checking current vehicle assignment…</SmallText>
        ) : assignmentState === 'error' && driver.isActive !== false ? (
          <SmallText>Current assignment could not be verified.</SmallText>
        ) : null}
      </Pressable>

      <View style={styles.actions}>
        {canEdit ? <Pressable
          accessibilityRole="button"
          onPress={onOpen}
          android_ripple={{ color: 'rgba(36, 86, 166, 0.12)' }}
          style={({ pressed }) => [styles.actionButton, styles.viewButton, pressed && styles.actionPressed]}
        >
          <FleetIcon name="driver" color={COLORS.blue} size={16} />
          <Text style={styles.viewText}>View profile</Text>
        </Pressable> : null}
        <Pressable
          accessibilityRole="button"
          onPress={onEdit}
          android_ripple={{ color: 'rgba(32, 42, 50, 0.12)' }}
          style={({ pressed }) => [styles.actionButton, styles.editButton, pressed && styles.actionPressed]}
        >
          <FleetIcon name="edit" color={COLORS.ink} size={16} />
          <Text style={styles.editText}>Edit driver</Text>
        </Pressable>
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  profile: { gap: 12, borderRadius: 10 },
  pressed: { opacity: 0.8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: COLORS.ink, fontSize: 17, fontWeight: '900' },
  role: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
  contact: { color: COLORS.muted, fontSize: 12 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  licence: {
    gap: 3,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
    paddingTop: 10,
  },
  licenceNumber: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
  licenceMeta: { color: COLORS.muted, fontSize: 12 },
  assignment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
    paddingTop: 10,
  },
  assignmentText: { flex: 1, minWidth: 0, gap: 2 },
  assignmentTitle: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
  assignmentSubtitle: { color: COLORS.muted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, paddingTop: 2 },
  actionButton: {
    minHeight: 40,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
    borderRadius: 9,
    paddingHorizontal: 10,
  },
  viewButton: { backgroundColor: '#eaf1fb' },
  editButton: { backgroundColor: '#f3f6f7' },
  actionPressed: { opacity: 0.65 },
  viewText: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
  editText: { color: COLORS.ink, fontSize: 12, fontWeight: '800' },
});
