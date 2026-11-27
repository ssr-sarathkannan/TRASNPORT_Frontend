import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLORS } from '../lib/constants';
import {
  documentStatus,
  documentSummary,
  vehicleAvailability,
  type AssignmentLookupState,
  type VehicleAvailability,
} from '../lib/vehiclePresentation';
import type { Assignment, Vehicle } from '../lib/types';

export type BadgeTone = 'green' | 'blue' | 'amber' | 'red' | 'slate';

const TONES: Record<BadgeTone, { background: string; foreground: string; dot: string }> = {
  green: { background: '#eaf7ef', foreground: '#176b42', dot: COLORS.green },
  blue: { background: '#eaf1fb', foreground: '#2456a6', dot: COLORS.blue },
  amber: { background: '#fff5db', foreground: '#8a5a00', dot: '#c88700' },
  red: { background: '#fff0ee', foreground: COLORS.red, dot: COLORS.red },
  slate: { background: '#eef1f3', foreground: '#596873', dot: '#7b8992' },
};

const AVAILABILITY: Record<VehicleAvailability, { label: string; tone: BadgeTone }> = {
  available: { label: 'Available', tone: 'green' },
  assigned: { label: 'Assigned', tone: 'blue' },
  maintenance: { label: 'In maintenance', tone: 'amber' },
  inactive: { label: 'Inactive', tone: 'slate' },
  checking: { label: 'Checking', tone: 'slate' },
  unknown: { label: 'Status unavailable', tone: 'slate' },
};

export function StatusBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  const colors = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: colors.background }]}>
      <View style={[styles.badgeDot, { backgroundColor: colors.dot }]} />
      <Text style={[styles.badgeText, { color: colors.foreground }]}>{label}</Text>
    </View>
  );
}

export function VehicleGlyph({ vehicleType, size = 48 }: { vehicleType: string; size?: number }) {
  const isCar = vehicleType.startsWith('car_');
  const color = COLORS.ink;
  return (
    <View style={[styles.glyph, { width: size, height: size }]}>
      <Svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24">
        {isCar ? (
          <>
            <Path d="m4 14 1.5-5a2 2 0 0 1 1.9-1.4h9.2A2 2 0 0 1 18.5 9l1.5 5v4h-2v-2H6v2H4z" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
            <Path d="M5 13h14M7.5 11h.01M16.5 11h.01" fill="none" stroke={color} strokeLinecap="round" strokeWidth="2" />
            <Circle cx="7.5" cy="14.5" r="1" fill={color} />
            <Circle cx="16.5" cy="14.5" r="1" fill={color} />
          </>
        ) : (
          <>
            <Rect x="4" y="3" width="16" height="17" rx="2.5" fill="none" stroke={color} strokeLinejoin="round" strokeWidth="1.8" />
            <Path d="M4 13h16M8 7h8M7 20v1M17 20v1" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
            <Circle cx="8" cy="17" r="1" fill={color} />
            <Circle cx="16" cy="17" r="1" fill={color} />
          </>
        )}
      </Svg>
    </View>
  );
}

export function FleetIcon({ name, color = COLORS.muted, size = 18 }: {
  name: 'add' | 'driver' | 'edit' | 'delete' | 'document' | 'seats' | 'fuel' | 'odometer';
  color?: string;
  size?: number;
}) {
  const common = {
    fill: 'none' as const,
    stroke: color,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth: 1.8,
  };
  let shape;

  switch (name) {
    case 'add':
      shape = <Path d="M12 5v14M5 12h14" {...common} />;
      break;
    case 'driver':
      shape = <><Circle cx="12" cy="8" r="3" {...common} /><Path d="M5 20a7 7 0 0 1 14 0z" {...common} /></>;
      break;
    case 'edit':
      shape = <Path d="m14 5 5 5M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z" {...common} />;
      break;
    case 'delete':
      shape = <><Path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" {...common} /></>;
      break;
    case 'document':
      shape = <><Path d="M6 3h8l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" {...common} /></>;
      break;
    case 'seats':
      shape = <><Path d="M8 4h6v7H8zM8 11v7M14 11v3h4v4M5 20h14" {...common} /></>;
      break;
    case 'fuel':
      shape = <><Path d="M5 21V4h10v17M3 21h14M8 8h4M15 8l3 3v6a2 2 0 0 0 4 0v-5l-3-3" {...common} /></>;
      break;
    case 'odometer':
      shape = <><Path d="M4 17a8 8 0 1 1 16 0M12 13l4-4M7 17h10" {...common} /><Circle cx="12" cy="13" r="1" fill={color} /></>;
      break;
  }

  return <Svg width={size} height={size} viewBox="0 0 24 24">{shape}</Svg>;
}

export function AvailabilityBadge({
  vehicle,
  assignment,
  lookupState,
}: {
  vehicle: Vehicle;
  assignment?: Assignment;
  lookupState: AssignmentLookupState;
}) {
  const status = AVAILABILITY[vehicleAvailability(vehicle, assignment, lookupState)];
  return <StatusBadge label={status.label} tone={status.tone} />;
}

export function DocumentSummaryBadge({ vehicle }: { vehicle: Vehicle }) {
  const summary = documentSummary(vehicle.documents);
  const labels = {
    expired: { label: `${summary.expired} expired`, tone: 'red' as const },
    dueSoon: { label: `${summary.dueSoon} due soon`, tone: 'amber' as const },
    review: { label: 'Review documents', tone: 'amber' as const },
    valid: { label: 'Documents valid', tone: 'green' as const },
    none: { label: 'No documents', tone: 'slate' as const },
  };
  return <StatusBadge {...labels[summary.status]} />;
}

export function DocumentExpiryBadge({ expiryDate }: { expiryDate?: string }) {
  const status = documentStatus(expiryDate);
  const labels = {
    expired: { label: 'Expired', tone: 'red' as const },
    dueSoon: { label: 'Due soon', tone: 'amber' as const },
    valid: { label: 'Valid', tone: 'green' as const },
    unknown: { label: 'Date unavailable', tone: 'slate' as const },
  };
  return <StatusBadge {...labels[status]} />;
}

const styles = StyleSheet.create({
  glyph: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#f5f7f8',
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  badge: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 11, fontWeight: '800' },
});
