import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../lib/constants';
import {
  assignedDriver,
  fuelTypeLabel,
  vehicleTypeLabel,
  type AssignmentLookupState,
} from '../lib/vehiclePresentation';
import type { Assignment, Vehicle } from '../lib/types';
import { FleetIcon, VehicleGlyph, AvailabilityBadge, DocumentSummaryBadge } from './VehicleVisuals';
import { SmallText } from './ui';

export function VehicleCard({
  vehicle,
  assignment,
  lookupState,
  onOpen,
  onEdit,
  onDelete,
}: {
  vehicle: Vehicle;
  assignment?: Assignment;
  lookupState: AssignmentLookupState;
  onOpen: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  const driver = assignedDriver(assignment);
  const modelLine = [vehicle.make, vehicle.model, vehicle.manufactureYear].filter(Boolean).join(' · ');

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View details for ${vehicle.regNo}`}
        onPress={onOpen}
        android_ripple={{ color: 'rgba(32, 42, 50, 0.08)' }}
        style={({ pressed }) => [styles.details, pressed && styles.pressed]}
      >
        <View style={styles.topRow}>
          <VehicleGlyph vehicleType={vehicle.vehicleType} />
          <View style={styles.identity}>
            <Text selectable numberOfLines={1} style={styles.registration}>{vehicle.regNo}</Text>
            <Text numberOfLines={1} style={styles.type}>{vehicleTypeLabel(vehicle.vehicleType)}</Text>
            <Text numberOfLines={2} style={styles.model}>{modelLine || 'Model not recorded'}</Text>
          </View>
        </View>

        <View style={styles.badges}>
          <AvailabilityBadge vehicle={vehicle} assignment={assignment} lookupState={lookupState} />
          <DocumentSummaryBadge vehicle={vehicle} />
        </View>

        <View style={styles.metrics}>
          <Metric icon="seats" value={`${vehicle.seatingCapacity} seats`} />
          <Metric icon="fuel" value={fuelTypeLabel(vehicle.fuelType)} />
          {vehicle.odometer != null ? <Metric icon="odometer" value={`${vehicle.odometer.toLocaleString('en-IN')} km`} /> : null}
        </View>

        {driver ? (
          <View style={styles.driverRow}>
            <FleetIcon name="driver" color={COLORS.blue} />
            <View style={styles.driverText}>
              <Text style={styles.driverName}>{driver.name}</Text>
              {driver.phone ? <Text style={styles.driverPhone}>{driver.phone}</Text> : null}
            </View>
          </View>
        ) : lookupState === 'loading' && vehicle.status === 'active' ? (
          <SmallText>Checking current assignment…</SmallText>
        ) : lookupState === 'error' && vehicle.status === 'active' ? (
          <SmallText>Assignment details could not be verified.</SmallText>
        ) : null}
      </Pressable>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${vehicle.regNo}`}
          onPress={onEdit}
          android_ripple={{ color: 'rgba(36, 86, 166, 0.12)' }}
          style={({ pressed }) => [styles.action, styles.editAction, pressed && styles.actionPressed]}
        >
          <FleetIcon name="edit" color={COLORS.blue} size={16} />
          <Text style={styles.editText}>Edit vehicle</Text>
        </Pressable>
        {onDelete ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete ${vehicle.regNo}`}
            onPress={onDelete}
            android_ripple={{ color: 'rgba(180, 35, 24, 0.1)' }}
            style={({ pressed }) => [styles.action, styles.deleteAction, pressed && styles.actionPressed]}
          >
            <FleetIcon name="delete" color={COLORS.red} size={16} />
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Metric({ icon, value }: { icon: 'seats' | 'fuel' | 'odometer'; value: string }) {
  return (
    <View style={styles.metric}>
      <FleetIcon name={icon} size={15} />
      <Text numberOfLines={1} style={styles.metricText}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.paper,
    shadowColor: COLORS.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  details: { gap: 12, padding: 14 },
  pressed: { opacity: 0.85 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  registration: { color: COLORS.ink, fontSize: 20, fontWeight: '900', letterSpacing: 0.4 },
  type: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
  model: { color: COLORS.muted, fontSize: 13, lineHeight: 18 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 1 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  metricText: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
    paddingTop: 10,
  },
  driverText: { flex: 1, minWidth: 0 },
  driverName: { color: COLORS.ink, fontSize: 13, fontWeight: '700' },
  driverPhone: { color: COLORS.muted, fontSize: 12, marginTop: 1 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.line,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#fbfcfc',
  },
  action: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
    borderRadius: 9,
    paddingHorizontal: 11,
  },
  editAction: { backgroundColor: '#eaf1fb' },
  deleteAction: { backgroundColor: '#fff0ee' },
  actionPressed: { opacity: 0.65 },
  editText: { color: COLORS.blue, fontSize: 12, fontWeight: '800' },
  deleteText: { color: COLORS.red, fontSize: 12, fontWeight: '800' },
});
