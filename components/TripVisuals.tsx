import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, SmallText } from './ui';
import { COLORS } from '../lib/constants';
import type { Assignment, User, Vehicle } from '../lib/types';

export const TRIP_STATUS_OPTIONS = [
  ['', 'All statuses'],
  ['pending', 'Pending'],
  ['assigned', 'Active'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
  ['rejected', 'Rejected'],
] as const;

const statusLabels: Record<Assignment['status'], string> = {
  pending: 'Pending',
  assigned: 'Active',
  completed: 'Completed',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
};

const statusStyles: Record<Assignment['status'], { backgroundColor: string; color: string }> = {
  pending: { backgroundColor: '#fff7df', color: '#765500' },
  assigned: { backgroundColor: '#eaf1ff', color: COLORS.blue },
  completed: { backgroundColor: '#eaf7ef', color: COLORS.green },
  cancelled: { backgroundColor: '#fff2f0', color: COLORS.red },
  rejected: { backgroundColor: '#fff2f0', color: COLORS.red },
};

function populated<T>(value: T | string | undefined): T | null {
  return value && typeof value === 'object' ? value : null;
}

function formatSchedule(value?: string) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

function TripStatusBadge({ status }: { status: Assignment['status'] }) {
  const appearance = statusStyles[status];
  return (
    <View style={[styles.statusBadge, { backgroundColor: appearance.backgroundColor }]}>
      <Text style={[styles.statusText, { color: appearance.color }]}>{statusLabels[status]}</Text>
    </View>
  );
}

function TripProgress({ status }: { status: Assignment['status'] }) {
  if (status === 'cancelled' || status === 'rejected') {
    return <SmallText>This trip did not proceed.</SmallText>;
  }

  const currentStep = status === 'pending' ? 0 : status === 'assigned' ? 1 : 2;
  const steps = ['Pending', 'Active', 'Completed'];
  return (
    <View accessibilityLabel={`Trip progress: ${statusLabels[status]}`} style={styles.progress}>
      {steps.map((label, index) => {
        const reached = index <= currentStep;
        return (
          <View key={label} style={styles.progressStep}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressLine, index === 0 && styles.hiddenLine, reached && styles.progressLineReached]} />
              <View style={[styles.progressDot, reached && styles.progressDotReached, index === currentStep && styles.progressDotCurrent]} />
              <View style={[styles.progressLine, index === steps.length - 1 && styles.hiddenLine, index < currentStep && styles.progressLineReached]} />
            </View>
            <Text style={[styles.progressLabel, index === currentStep && styles.progressLabelCurrent]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

function TripRoute({ pickup, destination }: { pickup?: string; destination?: string }) {
  if (!pickup && !destination) return null;
  return (
    <View style={styles.route}>
      <View style={styles.routeMarkers} accessibilityElementsHidden>
        <View style={styles.routeStart} />
        <View style={styles.routeConnector} />
        <View style={styles.routeEnd} />
      </View>
      <View style={styles.routeStops}>
        <View style={styles.routeStop}>
          <Text style={styles.stopLabel}>PICKUP</Text>
          <Text style={styles.stopName}>{pickup || 'Not specified'}</Text>
        </View>
        <View style={styles.routeStop}>
          <Text style={styles.stopLabel}>DESTINATION</Text>
          <Text style={styles.stopName}>{destination || 'Not specified'}</Text>
        </View>
      </View>
    </View>
  );
}

function Schedule({ startAt, endAt }: { startAt?: string; endAt?: string }) {
  if (!startAt && !endAt) return null;
  return (
    <View style={styles.schedule}>
      <View style={styles.scheduleCell}>
        <Text style={styles.stopLabel}>DEPARTURE</Text>
        <Text style={styles.scheduleText}>{formatSchedule(startAt)}</Text>
      </View>
      <View style={styles.scheduleDivider} />
      <View style={styles.scheduleCell}>
        <Text style={styles.stopLabel}>ARRIVAL</Text>
        <Text style={styles.scheduleText}>{formatSchedule(endAt)}</Text>
      </View>
    </View>
  );
}

function InfoTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <View style={styles.infoTile}>
      <Text style={styles.stopLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={2}>{value}</Text>
      {detail ? <Text style={styles.infoDetail} numberOfLines={2}>{detail}</Text> : null}
    </View>
  );
}

export function TripCard({ assignment, children }: { assignment: Assignment; children?: ReactNode }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const vehicle = populated<Vehicle>(assignment.vehicle);
  const driver = populated<User>(assignment.driver);
  const requester = populated<User>(assignment.requestedBy);
  const bookingType = assignment.type === 'request' ? 'Transport request' : 'Fleet assignment';
  const tripReference = `TRIP-${assignment._id.slice(-6).toUpperCase()}`;

  return (
    <Card>
      <View style={styles.cardHeader}>
        <View style={styles.headerCopy}>
          <Text style={styles.tripReference}>{tripReference}</Text>
          <SmallText>{bookingType}{assignment.passengerCount != null ? ` · ${assignment.passengerCount} passengers` : ''}</SmallText>
        </View>
        <TripStatusBadge status={assignment.status} />
      </View>

      <Text style={styles.purpose}>{assignment.purpose || 'Scheduled trip'}</Text>
      <TripRoute pickup={assignment.pickupLocation} destination={assignment.destination} />
      <Schedule startAt={assignment.startAt} endAt={assignment.endAt} />
      <TripProgress status={assignment.status} />

      <View style={styles.crewRow}>
        <InfoTile
          label="VEHICLE"
          value={vehicle?.regNo || (assignment.status === 'pending' ? 'Awaiting assignment' : 'Unavailable')}
          detail={vehicle ? [vehicle.make, vehicle.model].filter(Boolean).join(' ') : undefined}
        />
        <InfoTile
          label="DRIVER"
          value={driver?.name || (assignment.status === 'pending' ? 'Awaiting assignment' : 'Unavailable')}
          detail={driver?.phone}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: detailsOpen }}
        onPress={() => setDetailsOpen((open) => !open)}
        style={({ pressed }) => [styles.detailsToggle, pressed && styles.pressed]}
      >
        <Text style={styles.detailsText}>{detailsOpen ? 'Hide trip details' : 'View trip details'}</Text>
        <Text style={styles.detailsChevron}>{detailsOpen ? '−' : '+'}</Text>
      </Pressable>
      {detailsOpen ? (
        <View style={styles.detailsPanel}>
          <DetailRow label="Booking ID" value={assignment._id} />
          <DetailRow label="Booking type" value={bookingType} />
          {assignment.passengerCount != null ? <DetailRow label="Passengers" value={`${assignment.passengerCount}`} /> : null}
          {assignment.preferredVehicleType ? <DetailRow label="Requested vehicle" value={assignment.preferredVehicleType.replace(/_/g, ' ')} /> : null}
          {requester?.name ? <DetailRow label="Requested by" value={requester.name} /> : null}
          {assignment.createdAt ? <DetailRow label="Booked on" value={formatSchedule(assignment.createdAt)} /> : null}
          {assignment.notes ? <DetailRow label="Notes" value={assignment.notes} /> : null}
          {assignment.history?.length ? (
            <DetailRow
              label="Latest status change"
              value={`${assignment.history[assignment.history.length - 1].fromStatus || 'new'} → ${assignment.history[assignment.history.length - 1].toStatus}${assignment.history[assignment.history.length - 1].reason ? ` · ${assignment.history[assignment.history.length - 1].reason}` : ''}`}
            />
          ) : null}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text selectable style={styles.detailValue}>{value}</Text>
    </View>
  );
}

export function TripSheetCard({ children }: { children: ReactNode }) {
  return (
    <View style={styles.historyCard}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  headerCopy: { flex: 1, gap: 3 },
  tripReference: { color: COLORS.ink, fontSize: 13, fontWeight: '900', letterSpacing: 0.6 },
  statusBadge: { borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  statusText: { fontSize: 12, fontWeight: '800' },
  purpose: { color: COLORS.ink, fontSize: 18, fontWeight: '800', lineHeight: 24 },
  route: { flexDirection: 'row', gap: 12, paddingVertical: 3 },
  routeMarkers: { width: 14, alignItems: 'center', paddingTop: 4, paddingBottom: 8 },
  routeStart: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.blue, zIndex: 1 },
  routeConnector: { width: 2, flex: 1, minHeight: 20, backgroundColor: COLORS.line, marginVertical: -1 },
  routeEnd: { width: 10, height: 10, borderWidth: 2, borderColor: COLORS.green, borderRadius: 2, backgroundColor: COLORS.paper, zIndex: 1 },
  routeStops: { flex: 1, gap: 10 },
  routeStop: { gap: 2 },
  stopLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  stopName: { color: COLORS.ink, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  schedule: { flexDirection: 'row', borderWidth: 1, borderColor: COLORS.line, borderRadius: 12, padding: 11, backgroundColor: '#fafbfb', gap: 12 },
  scheduleCell: { flex: 1, gap: 4 },
  scheduleDivider: { width: StyleSheet.hairlineWidth, backgroundColor: COLORS.line },
  scheduleText: { color: COLORS.ink, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  progress: { flexDirection: 'row', paddingTop: 2 },
  progressStep: { flex: 1, alignItems: 'center', gap: 4 },
  progressTrack: { width: '100%', height: 14, flexDirection: 'row', alignItems: 'center' },
  progressLine: { flex: 1, height: 2, backgroundColor: COLORS.line },
  hiddenLine: { backgroundColor: 'transparent' },
  progressLineReached: { backgroundColor: COLORS.green },
  progressDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: COLORS.line, backgroundColor: COLORS.paper },
  progressDotReached: { borderColor: COLORS.green, backgroundColor: COLORS.green },
  progressDotCurrent: { width: 13, height: 13, borderRadius: 7, borderWidth: 3, borderColor: COLORS.green, backgroundColor: COLORS.paper },
  progressLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '600' },
  progressLabelCurrent: { color: COLORS.ink, fontWeight: '800' },
  crewRow: { flexDirection: 'row', gap: 9 },
  infoTile: { flex: 1, minWidth: 0, borderRadius: 11, backgroundColor: '#f5f7f8', padding: 10, gap: 4 },
  infoValue: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
  infoDetail: { color: COLORS.muted, fontSize: 11, lineHeight: 15 },
  detailsToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40, paddingHorizontal: 2 },
  detailsText: { color: COLORS.blue, fontSize: 13, fontWeight: '800' },
  detailsChevron: { color: COLORS.blue, fontSize: 20, fontWeight: '700' },
  pressed: { opacity: 0.68 },
  detailsPanel: { gap: 9, borderTopColor: COLORS.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  detailRow: { gap: 2 },
  detailLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  detailValue: { color: COLORS.ink, fontSize: 13, lineHeight: 19 },
  historyCard: { backgroundColor: COLORS.paper, borderColor: COLORS.line, borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
});
