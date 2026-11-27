import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../auth/AuthProvider';
import { DriverAccountBadge, DriverAvatar, DriverAvailabilityBadge, DriverLicenceBadge } from '../../components/DriverVisuals';
import { FleetIcon } from '../../components/VehicleVisuals';
import { ActionButton, Card, Loading, Notice, Pagination, Screen, SmallText } from '../../components/ui';
import { COLORS } from '../../lib/constants';
import api, { getErrorMessage } from '../../lib/api';
import type { Assignment, PageResult, User } from '../../lib/types';
import { isManager } from '../../lib/types';
import { driverAssignmentForDriver, type DriverLookupState } from '../../lib/driverPresentation';

const TRIP_PAGE_SIZE = 8;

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

export default function DriverDetailsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { id: idParam } = useLocalSearchParams<{ id?: string | string[] }>();
  const driverId = Array.isArray(idParam) ? idParam[0] : idParam;
  const canManage = isManager(user?.role);
  const [driver, setDriver] = useState<User | null>(null);
  const [activeAssignment, setActiveAssignment] = useState<Assignment>();
  const [availableDriverIds, setAvailableDriverIds] = useState<Set<string>>(new Set());
  const [availabilityState, setAvailabilityState] = useState<DriverLookupState>('loading');
  const [assignmentState, setAssignmentState] = useState<DriverLookupState>('loading');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [availabilityError, setAvailabilityError] = useState('');
  const [assignmentError, setAssignmentError] = useState('');
  const [tripHistory, setTripHistory] = useState<Assignment[]>([]);
  const [tripPage, setTripPage] = useState(1);
  const [tripPagination, setTripPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [tripLoading, setTripLoading] = useState(false);
  const [tripError, setTripError] = useState('');

  const loadDriver = useCallback(async () => {
    if (!driverId) {
      setError('Driver ID is missing.');
      setLoading(false);
      return;
    }
    if (!canManage) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    setAvailabilityError('');
    setAssignmentError('');
    setAvailabilityState('loading');
    setAssignmentState('loading');
    setActiveAssignment(undefined);

    try {
      const { data } = await api.get<{ data: User }>(`/users/${encodeURIComponent(driverId)}`);
      if (data.data.role !== 'driver') {
        setDriver(null);
        setError('This account does not have a driver profile.');
        return;
      }
      setDriver(data.data);

      const [availabilityResult, assignmentResult] = await Promise.allSettled([
        api.get<{ data: { drivers: User[] } }>('/vehicle-assignments/availability'),
        data.data.phone
          ? api.get<PageResult<Assignment>>('/vehicle-assignments', {
              params: { page: 1, limit: 100, status: 'assigned', search: data.data.phone },
            })
          : Promise.reject(new Error('Driver phone number is not available for assignment lookup.')),
      ]);

      if (availabilityResult.status === 'fulfilled') {
        setAvailableDriverIds(new Set(availabilityResult.value.data.data.drivers.map((available) => available._id)));
        setAvailabilityState('ready');
      } else {
        setAvailabilityState('error');
        setAvailabilityError(getErrorMessage(availabilityResult.reason));
      }

      if (assignmentResult.status === 'fulfilled') {
        setActiveAssignment(driverAssignmentForDriver(assignmentResult.value.data.data, data.data._id));
        setAssignmentState('ready');
      } else {
        setAssignmentState('error');
        setAssignmentError(getErrorMessage(assignmentResult.reason));      
      }
    } catch (loadError) {
      setDriver(null);
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [canManage, driverId]);

  const loadTrips = useCallback(async (target: User, page: number) => {
    if (!target.phone) {
      setTripHistory([]);
      setTripError('Trip history cannot be searched because the driver phone number is unavailable.');
      return;
    }
    setTripLoading(true);
    setTripError('');
    try {
      const { data } = await api.get<PageResult<Assignment>>('/vehicle-assignments', {
        params: { page, limit: TRIP_PAGE_SIZE, status: 'completed', search: target.phone },
      });
      setTripHistory(data.data.filter((trip) => {
        const tripDriverId = typeof trip.driver === 'string' ? trip.driver : trip.driver?._id;
        return tripDriverId === target._id;
      }));
      setTripPagination(data.pagination || { page: 1, pages: 1, total: data.data.length });
    } catch (loadError) {
      setTripHistory([]);
      setTripError(getErrorMessage(loadError));
    } finally {
      setTripLoading(false);
    }
  }, []);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDriver();
  }, [loadDriver]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (driver) void loadTrips(driver, tripPage);
  }, [driver, loadTrips, tripPage]);

  if (!canManage) return <Screen><Notice>You do not have permission to view driver profiles.</Notice></Screen>;
  if (loading && !driver) return <Screen><Loading label="Loading driver profile..." /></Screen>;
  if (!driver) {
    return (
      <Screen refreshing={loading} onRefresh={() => void loadDriver()}>
        <Notice>{error || 'Driver profile could not be loaded.'}</Notice>
        <ActionButton title="Try again" onPress={() => void loadDriver()} disabled={loading} />
      </Screen>
    );
  }   

  const profile = driver.driverProfile;
  const assignedVehicle = activeAssignment && typeof activeAssignment.vehicle !== 'string'
    ? activeAssignment.vehicle
    : undefined;

  return (
    <Screen refreshing={loading} onRefresh={() => void loadDriver()}>
      {error ? <Notice>{error}</Notice> : null}
      {availabilityError ? <Notice>Availability could not be verified: {availabilityError}</Notice> : null}
      {assignmentError ? <Notice>Current assignment could not be verified: {assignmentError}</Notice> : null}

      <Card>
        <View style={styles.profileHeader}>
          <DriverAvatar name={driver.name} size={68} />
          <View style={styles.profileIdentity}>
            <Text style={styles.name}>{driver.name}</Text>
            <Text style={styles.role}>Driver profile</Text>
            <Text style={styles.contact}>{driver.phone || 'Phone not recorded'}</Text>
            {driver.email ? <Text style={styles.contact}>{driver.email}</Text> : null}
          </View>
        </View>
        <View style={styles.badges}>
          <DriverAvailabilityBadge
            driver={driver}
            assignment={activeAssignment}
            availableDriverIds={availableDriverIds}
            availabilityState={availabilityState}
            assignmentState={assignmentState}
          />
          <DriverLicenceBadge expiryDate={profile?.licenseExpiry} />
          <DriverAccountBadge isActive={driver.isActive} />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/people', params: { editId: driver._id } })}
          android_ripple={{ color: 'rgba(32, 42, 50, 0.12)' }}
          style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
        >
          <FleetIcon name="edit" color={COLORS.ink} size={17} />
          <Text style={styles.editText}>Edit driver</Text>
        </Pressable>
      </Card>

      <Card>
        <SectionTitle>Driving licence</SectionTitle>
        <View style={styles.infoGrid}>
          <InfoRow label="Licence number" value={profile?.licenseNumber} />
          <InfoRow label="Class" value={profile?.licenseClass} />
          <InfoRow label="Expiry date" value={formatDate(profile?.licenseExpiry)} />
          <InfoRow label="PSV badge" value={profile?.badgeNumber} />
        </View>
      </Card>

      <Card>
        <View style={styles.sectionHeader}>
          <SectionTitle>Current assignment</SectionTitle>
          <FleetIcon name="driver" color={COLORS.blue} />
        </View>
        {assignedVehicle ? (
          <>
            <InfoRow label="Vehicle" value={`${assignedVehicle.regNo} · ${[assignedVehicle.make, assignedVehicle.model].filter(Boolean).join(' ')}`} />
            {activeAssignment?.purpose ? <InfoRow label="Purpose" value={activeAssignment.purpose} /> : null}
            {activeAssignment?.startAt ? <InfoRow label="Start" value={formatDate(activeAssignment.startAt)} /> : null}
            {activeAssignment?.endAt ? <InfoRow label="End" value={formatDate(activeAssignment.endAt)} /> : null}
          </>
        ) : (
          <SmallText>
            {assignmentState === 'loading'
              ? 'Checking current assignment…'
              : assignmentState === 'error'
                ? 'Assignment details are unavailable.'
                : driver.isActive === false
                  ? 'This driver account is inactive.'
                  : availableDriverIds.has(driver._id)
                    ? 'No current vehicle assignment.'
                    : 'No current assignment. The driver may not meet current availability requirements.'}
          </SmallText>
        )}
      </Card>

      <Card>
        <SectionTitle>Driver information</SectionTitle>
        <View style={styles.infoGrid}>
          <InfoRow label="Staff / student ID" value={driver.idNumber} />
          <InfoRow label="Experience" value={profile?.experienceYears == null ? undefined : `${profile.experienceYears} years`} />
          <InfoRow label="Date joined" value={formatDate(profile?.dateOfJoining)} />
          <InfoRow label="Date of birth" value={formatDate(profile?.dateOfBirth)} />
          <InfoRow label="Blood group" value={profile?.bloodGroup} />
          <InfoRow label="Address" value={profile?.address} />
          <InfoRow label="Emergency contact" value={profile?.emergencyContactName} />
          <InfoRow label="Emergency phone" value={profile?.emergencyContactPhone} />
        </View>
      </Card>

      <View style={styles.tripsHeading}>
        <View style={styles.tripTitle}>
          <SectionTitle>Recent trip activity</SectionTitle>
          <SmallText>Completed assignments and trip-sheet records.</SmallText>
        </View>
      </View>
      {tripError ? <Notice>{tripError}</Notice> : null}
      {tripLoading && !tripHistory.length ? <Loading label="Loading driver activity..." /> : null}
      {tripHistory.map((trip) => {
        const vehicle = typeof trip.vehicle === 'object' ? trip.vehicle : undefined;
        return (
          <Card key={trip._id}>
            <View style={styles.tripTop}>
              <View style={styles.tripInfo}>
                <Text style={styles.tripName}>{trip.purpose || 'Completed trip'}</Text>
                <SmallText>{vehicle?.regNo || 'Vehicle not recorded'}{vehicle ? ` · ${[vehicle.make, vehicle.model].filter(Boolean).join(' ')}` : ''}</SmallText>
              </View>
              <Text style={styles.completed}>Completed</Text>
            </View>
            {trip.startAt ? <InfoRow label="Trip date" value={formatDate(trip.startAt)} /> : null}
            {trip.destination ? <InfoRow label="Route" value={`${trip.pickupLocation || 'Pickup'} → ${trip.destination}`} /> : null}
            <ActionButton
              title="View trip-sheet history"
              secondary
              onPress={() => router.push({ pathname: '/trip-sheets/[assignmentId]', params: { assignmentId: trip._id } })}
            />
          </Card>
        );
      })}
      {!tripLoading && !tripError && tripHistory.length === 0 ? (
        <Card><SmallText>No completed trips are recorded for this driver.</SmallText></Card>
      ) : null}
      <Pagination
        page={tripPagination.page}
        pages={tripPagination.pages}
        total={tripPagination.total}
        limit={TRIP_PAGE_SIZE}
        onChange={setTripPage}
        disabled={tripLoading}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileIdentity: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: COLORS.ink, fontSize: 21, fontWeight: '900' },
  role: { color: COLORS.blue, fontSize: 13, fontWeight: '800' },
  contact: { color: COLORS.muted, fontSize: 13 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  editButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: COLORS.accent,
  },
  pressed: { opacity: 0.65 },
  editText: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
  sectionTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  infoRow: { flex: 1, minWidth: '42%', gap: 3, paddingVertical: 7 },
  infoLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  infoValue: { color: COLORS.ink, fontSize: 14, fontWeight: '600' },
  tripsHeading: { flexDirection: 'row', justifyContent: 'space-between' },
  tripTitle: { gap: 3 },
  tripTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tripInfo: { flex: 1, minWidth: 0, gap: 3 },
  tripName: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  completed: { color: COLORS.green, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
});
