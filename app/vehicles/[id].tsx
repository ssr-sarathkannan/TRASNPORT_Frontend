import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActionButton, Card, Loading, Notice, Screen, SmallText } from '../../components/ui';
import { AvailabilityBadge, DocumentExpiryBadge, DocumentSummaryBadge, FleetIcon, VehicleGlyph } from '../../components/VehicleVisuals';
import { useAuth } from '../../auth/AuthProvider';
import { COLORS, VEHICLE_STATUSES } from '../../lib/constants';
import api, { getErrorMessage } from '../../lib/api';
import type { Assignment, PageResult, Vehicle } from '../../lib/types';
import { isManager } from '../../lib/types';
import {
  assignedDriver,
  assignmentForVehicle,
  documentTypeLabel,
  fuelTypeLabel,
  vehicleTypeLabel,
  type AssignmentLookupState,
} from '../../lib/vehiclePresentation';

function formatDate(value?: string) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function InfoRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value == null || value === '' ? 'Not recorded' : String(value)}</Text>
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export default function VehicleDetailsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id?: string | string[] }>();
  const vehicleId = Array.isArray(idParam) ? idParam[0] : idParam;
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [assignment, setAssignment] = useState<Assignment>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [assignmentError, setAssignmentError] = useState('');
  const [assignmentLookup, setAssignmentLookup] = useState<AssignmentLookupState>('loading');
  const canManage = isManager(user?.role);

  const load = useCallback(async () => {
    if (!vehicleId) {
      setError('Vehicle ID is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    setAssignmentError('');
    setAssignmentLookup('loading');
    setAssignment(undefined);
    try {
      const { data } = await api.get<{ data: Vehicle }>(`/vehicles/${encodeURIComponent(vehicleId)}`);
      setVehicle(data.data);
      try {
        const { data: assignmentPage } = await api.get<PageResult<Assignment>>('/vehicle-assignments', {
          params: { page: 1, limit: 100, status: 'assigned', search: data.data.regNo },
        });
        setAssignment(assignmentForVehicle(assignmentPage.data, data.data._id));
        setAssignmentLookup('ready');
      } catch (loadAssignmentError) {
        setAssignmentLookup('error');
        setAssignmentError(getErrorMessage(loadAssignmentError));
      }
    } catch (loadVehicleError) {
      setVehicle(null);
      setError(getErrorMessage(loadVehicleError));
    } finally {
      setLoading(false);
    }
  }, [vehicleId]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!canManage) return <Screen><Notice>You do not have permission to view fleet vehicles.</Notice></Screen>;
  if (loading && !vehicle) return <Screen><Loading label="Loading vehicle details..." /></Screen>;
  if (!vehicle) {
    return (
      <Screen refreshing={loading} onRefresh={() => void load()}>
        <Notice>{error || 'Vehicle details could not be loaded.'}</Notice>
        <ActionButton title="Try again" onPress={() => void load()} disabled={loading} />
      </Screen>
    );
  }

  const driver = assignedDriver(assignment);
  const statusLabel = VEHICLE_STATUSES.find(([status]) => status === vehicle.status)?.[1] || vehicle.status;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      {error ? <Notice>{error}</Notice> : null}
      {assignmentError ? <Notice>Assignment details could not be verified: {assignmentError}</Notice> : null}

      <Card>
        <View style={styles.hero}>
          <VehicleGlyph vehicleType={vehicle.vehicleType} size={58} />
          <View style={styles.heroText}>
            <Text selectable style={styles.registration}>{vehicle.regNo}</Text>
            <Text style={styles.vehicleName}>{[vehicle.make, vehicle.model].filter(Boolean).join(' ') || 'Model not recorded'}</Text>
            <Text style={styles.vehicleType}>{vehicleTypeLabel(vehicle.vehicleType)}</Text>
          </View>
        </View>
        <View style={styles.badges}>
          <AvailabilityBadge vehicle={vehicle} assignment={assignment} lookupState={assignmentLookup} />
          <DocumentSummaryBadge vehicle={vehicle} />
        </View>
        {canManage ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/fleet', params: { editId: vehicle._id } })}
            android_ripple={{ color: 'rgba(36, 86, 166, 0.12)' }}
            style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
          >
            <FleetIcon name="edit" color={COLORS.blue} size={17} />
            <Text style={styles.editText}>Edit vehicle</Text>
          </Pressable>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Vehicle information</SectionTitle>
        <View style={styles.infoGrid}>
          <InfoRow label="Condition" value={statusLabel} />
          <InfoRow label="Manufacture year" value={vehicle.manufactureYear} />
          <InfoRow label="Color" value={vehicle.color} />
          <InfoRow label="Seating capacity" value={`${vehicle.seatingCapacity} seats`} />
          <InfoRow label="Fuel type" value={fuelTypeLabel(vehicle.fuelType)} />
          <InfoRow label="Odometer" value={vehicle.odometer == null ? undefined : `${vehicle.odometer.toLocaleString('en-IN')} km`} />
          <InfoRow label="Chassis number" value={vehicle.chassisNo} />
          <InfoRow label="Engine number" value={vehicle.engineNo} />
        </View>
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <SectionTitle>Current assignment</SectionTitle>
          <FleetIcon name="driver" color={COLORS.blue} />
        </View>
        {driver ? (
          <>
            <InfoRow label="Assigned driver" value={driver.name} />
            {driver.phone ? <InfoRow label="Phone" value={driver.phone} /> : null}
            {assignment?.purpose ? <InfoRow label="Purpose" value={assignment.purpose} /> : null}
            {assignment?.startAt ? <InfoRow label="Start" value={formatDate(assignment.startAt)} /> : null}
            {assignment?.endAt ? <InfoRow label="End" value={formatDate(assignment.endAt)} /> : null}
          </>
        ) : (
          <SmallText>
            {assignmentLookup === 'loading'
              ? 'Checking for an active assignment…'
              : assignmentLookup === 'error'
                ? 'Assignment details are unavailable.'
                : vehicle.status === 'active'
                  ? 'No active driver assignment.'
                  : 'This vehicle is not currently available for assignment.'}
          </SmallText>
        )}
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <SectionTitle>Documents</SectionTitle>
          <FleetIcon name="document" color={COLORS.blue} />
        </View>
        {vehicle.documents?.length ? vehicle.documents.map((document, index) => (
          <View key={document._id || `${document.type}-${index}`} style={styles.document}>
            <View style={styles.documentTop}>
              <View style={styles.documentName}>
                <Text style={styles.documentTitle}>{documentTypeLabel(document.type)}</Text>
                {document.number ? <SmallText>{document.number}</SmallText> : null}
              </View>
              <DocumentExpiryBadge expiryDate={document.expiryDate} />
            </View>
            <View style={styles.documentDates}>
              <InfoRow label="Issued" value={formatDate(document.issueDate)} />
              <InfoRow label="Expires" value={formatDate(document.expiryDate)} />
              <InfoRow label="Proof image" value={document.proofImage?.filename ? 'Attached' : 'Not attached'} />
            </View>
          </View>
        )) : <SmallText>No vehicle documents have been recorded.</SmallText>}
      </Card>

      <Card>
        <SectionTitle>Equipment and notes</SectionTitle>
        <InfoRow label="FASTag" value={vehicle.fastagAvailable ? 'Available' : 'Not available'} />
        {vehicle.fastagAvailable ? (
          <>
            <InfoRow label="Issuing bank" value={vehicle.fastagIssuingBank} />
            <InfoRow label="FASTag ID" value={vehicle.fastagId} />
            <InfoRow label="FASTag status" value={vehicle.fastagStatus} />
          </>
        ) : null}
        <InfoRow label="GPS device ID" value={vehicle.gpsDeviceId} />
        {vehicle.notes ? <Text style={styles.notes}>{vehicle.notes}</Text> : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroText: { flex: 1, minWidth: 0, gap: 3 },
  registration: { color: COLORS.ink, fontSize: 24, fontWeight: '900', letterSpacing: 0.5 },
  vehicleName: { color: COLORS.ink, fontSize: 15, fontWeight: '700' },
  vehicleType: { color: COLORS.muted, fontSize: 13 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  editButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: '#eaf1fb',
  },
  pressed: { opacity: 0.65 },
  editText: { color: COLORS.blue, fontSize: 13, fontWeight: '800' },
  sectionTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  infoRow: { flex: 1, minWidth: '42%', gap: 3, paddingVertical: 7 },
  infoLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  infoValue: { color: COLORS.ink, fontSize: 14, fontWeight: '600' },
  document: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line, paddingTop: 12 },
  documentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  documentName: { flex: 1, minWidth: 0, gap: 3 },
  documentTitle: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
  documentDates: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  notes: { color: COLORS.ink, fontSize: 14, lineHeight: 20, paddingTop: 4 },
});
