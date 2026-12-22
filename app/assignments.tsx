import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, ChoiceField, DateTimeField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import api, { getErrorMessage } from '../lib/api';
import { COLORS } from '../lib/constants';
import type { Assignment, PageResult, User, Vehicle } from '../lib/types';
import { isManager } from '../lib/types';
import { TripCard, TRIP_STATUS_OPTIONS } from '../components/TripVisuals';

type Availability = { vehicles: Vehicle[]; drivers: User[] };
const assignmentTypes = [['', 'All types'], ['availability', 'Fleet assignment'], ['request', 'Transport request']] as const;
const PAGE_SIZE = 20;
const isValidDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const isValidDateTime = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) &&
    date.getFullYear() === Number(value.slice(0, 4)) &&
    date.getMonth() + 1 === Number(value.slice(5, 7)) &&
    date.getDate() === Number(value.slice(8, 10)) &&
    date.getHours() === Number(value.slice(11, 13)) &&
    date.getMinutes() === Number(value.slice(14, 16));
};

export default function AssignmentsScreen() {
  const { user } = useAuth();
  const canManage = isManager(user?.role);
  const canReview = user?.role === 'admin' || user?.canApproveTransport === true;
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [availability, setAvailability] = useState<Availability>({ vehicles: [], drivers: [] });
  const [createOpen, setCreateOpen] = useState(false);
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [assigningRequest, setAssigningRequest] = useState<Assignment | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState({ status: '', type: '', from: '', to: '', page: 1 });
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const availabilityRequestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    if ((filters.from && !isValidDate(filters.from)) || (filters.to && !isValidDate(filters.to))) {
      setError('Use YYYY-MM-DD for assignment date filters.');
      setLoading(false);
      return;
    }
    if (filters.from && filters.to && filters.from > filters.to) {
      setError('The from date must be on or before the to date.');
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get<PageResult<Assignment>>('/vehicle-assignments', {
        params: {
          page: filters.page,
          limit: PAGE_SIZE,
          search: searchQuery || undefined,
          status: filters.status || undefined,
          type: filters.type || undefined,
          from: filters.from || undefined,
          to: filters.to || undefined,
          sortBy: 'createdAt',
          order: 'desc',
        },
      });
      if (data.data.length === 0 && filters.page > (data.pagination?.pages || 1)) {
        setFilters((current) => ({ ...current, page: data.pagination?.pages || 1 }));
      } else {
        setAssignments(data.data);
        setPagination(data.pagination || { page: 1, pages: 1, total: data.data.length });
      }
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [filters, searchQuery]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const setFilter = (key: keyof typeof filters, value: string | number) => {
    setFilters((current) => ({ ...current, [key]: value, ...(key === 'page' ? {} : { page: 1 }) }));
  };
  const hasFilters = Boolean(search || filters.status || filters.type || filters.from || filters.to);

  const loadAvailability = useCallback(async (
    request?: Assignment,
    windowStart = '',
    windowEnd = '',
  ) => {
    const requestId = ++availabilityRequestId.current;
    setLoadingOptions(true);
    setError('');
    setAvailability({ vehicles: [], drivers: [] });
    setVehicleId('');
    setDriverId('');
    try {
      const params = request ? {
        startAt: request.startAt,
        endAt: request.endAt,
        passengerCount: request.passengerCount,
        vehicleType: request.preferredVehicleType,
      } : (windowStart && windowEnd ? {
        startAt: new Date(`${windowStart}:00`).toISOString(),
        endAt: new Date(`${windowEnd}:00`).toISOString(),
      } : {});
      const { data } = await api.get<{ data: Availability }>('/vehicle-assignments/availability', { params });
      if (requestId !== availabilityRequestId.current) return;
      setAvailability(data.data);
      if (data.data.vehicles[0]) setVehicleId(data.data.vehicles[0]._id);
      if (data.data.drivers[0]) setDriverId(data.data.drivers[0]._id);
      if (!data.data.vehicles.length || !data.data.drivers.length) {
        setNotice('No available vehicle or licensed driver matches this assignment.');
      }
    } catch (loadError) {
      if (requestId === availabilityRequestId.current) setError(getErrorMessage(loadError));
    } finally {
      if (requestId === availabilityRequestId.current) setLoadingOptions(false);
    }
  }, []);

  const updateScheduleWindow = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    if (!nextStart && !nextEnd) {
      void loadAvailability(undefined, '', '');
      return;
    }

    const start = new Date(nextStart);
    const end = new Date(nextEnd);
    if (
      !nextStart ||
      !nextEnd ||
      !isValidDateTime(nextStart) ||
      !isValidDateTime(nextEnd) ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start ||
      start <= new Date()
    ) {
      availabilityRequestId.current += 1;
      setLoadingOptions(false);
      setAvailability({ vehicles: [], drivers: [] });
      setVehicleId('');
      setDriverId('');
      return;
    }

    void loadAvailability(undefined, nextStart, nextEnd);
  };

  const createAssignment = async () => {
    if (!vehicleId || !driverId) {
      setError('Select an available vehicle and driver.');
      return;
    }
    if (Boolean(startDate) !== Boolean(endDate)) {
      setError('Select both a start and end time, or leave both empty.');
      return;
    }
    if (startDate || endDate) {
      if (!isValidDateTime(startDate) || !isValidDateTime(endDate) || new Date(endDate) <= new Date(startDate)) {
        setError('Enter a valid future start time and an end time after it.');
        return;
      }
    }
    if ((startDate || endDate) && new Date(startDate) <= new Date()) {
      setError('The scheduled start time must be in the future.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.post('/vehicle-assignments', {
        vehicle: vehicleId,
        driver: driverId,
        purpose: purpose.trim() || undefined,
        notes: notes.trim() || undefined,
        ...(startDate && endDate ? {
          startAt: new Date(startDate).toISOString(),
          endAt: new Date(endDate).toISOString(),
        } : {}),
      });
      setCreateOpen(false);
      setPurpose('');
      setNotes('');
      setStartDate('');
      setEndDate('');
      setNotice('Assignment submitted for Transport Administration approval.');
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const assignRequest = async () => {
    if (!assigningRequest || !vehicleId || !driverId) {
      setError('Select an available vehicle and driver.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.patch(`/vehicle-assignments/${assigningRequest._id}/assign`, {
        vehicle: vehicleId,
        driver: driverId,
      });
      setAssigningRequest(null);
      setNotice('Request assigned successfully.');
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = (assignment: Assignment, status: 'rejected' | 'cancelled' | 'completed') => {
    const title = status === 'completed' ? 'Complete assignment?' : status === 'rejected' ? 'Reject request?' : 'Cancel assignment?';
    Alert.alert(title, `Update ${assignment.purpose || 'this assignment'}?`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: status.charAt(0).toUpperCase() + status.slice(1),
        style: status === 'rejected' || status === 'cancelled' ? 'destructive' : 'default',
        onPress: () => {
          void api.patch(`/vehicle-assignments/${assignment._id}/status`, { status })
            .then(() => {
              setNotice(`Assignment ${status}.`);
              return load();
            })
            .catch((changeError: unknown) => setError(getErrorMessage(changeError)));
        },
      },
    ]);
  };

  if (!canManage && !canReview) return <Screen><Notice>This page is for Transport Administration and fleet managers.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <Heading title="Assignments" subtitle={`${pagination.total} records · Schedule fleet and process transport requests.`} />
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <Card>
        <Text style={{ color: COLORS.ink, fontWeight: '800', fontSize: 17 }}>Find trips</Text>
        <Field label="Search" value={search} onChangeText={setSearch} placeholder="Purpose, destination, vehicle, or driver" />
        <ChoiceField label="Trip status" value={filters.status} options={TRIP_STATUS_OPTIONS} onChange={(value) => setFilter('status', value)} />
        <ChoiceField label="Record type" value={filters.type} options={assignmentTypes} onChange={(value) => setFilter('type', value)} />
        <DateTimeField label="From date" value={filters.from} onChangeText={(value) => setFilter('from', value)} clearable placeholder="Select start date" />
        <DateTimeField label="To date" value={filters.to} onChangeText={(value) => setFilter('to', value)} clearable placeholder="Select end date" />
        {hasFilters ? <ActionButton title="Clear filters" secondary onPress={() => {
          setSearch('');
          setFilters({ status: '', type: '', from: '', to: '', page: 1 });
        }} /> : null}
      </Card>
      {canManage && !createOpen ? (
        <ActionButton
          title="Create assignment"
          onPress={() => {
            setAssigningRequest(null);
            setCreateOpen(true);
            setNotice('');
            void loadAvailability(undefined, startDate, endDate);
          }}
        />
      ) : canManage && createOpen ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontSize: 18, fontWeight: '800' }}>Schedule a fleet assignment</Text>
          <SmallText>Choose a driver and vehicle that are available for this assignment.</SmallText>
          <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>ASSIGNMENT DETAILS</Text>
          <Field label="Purpose (optional)" value={purpose} onChangeText={setPurpose} />
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline />
          <DateTimeField label="Start time (optional)" mode="datetime" value={startDate} onChangeText={(value) => updateScheduleWindow(value, endDate)} clearable placeholder="Select start time" />
          <DateTimeField label="End time (optional)" mode="datetime" value={endDate} onChangeText={(value) => updateScheduleWindow(startDate, value)} clearable placeholder="Select end time" />
          <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>AVAILABLE FLEET</Text>
          {loadingOptions ? <Loading label="Checking availability..." /> : (
            <AvailabilityFields
              availability={availability}
              vehicleId={vehicleId}
              driverId={driverId}
              setVehicleId={setVehicleId}
              setDriverId={setDriverId}
            />
          )}
          <ActionButton title={saving ? 'Creating...' : 'Create assignment'} onPress={() => void createAssignment()} disabled={saving || loadingOptions} />
          <ActionButton title="Cancel" secondary onPress={() => setCreateOpen(false)} disabled={saving} />
        </Card>
      ) : null}

      {assigningRequest ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontSize: 18, fontWeight: '800' }}>Assign transport request</Text>
          <SmallText>{assigningRequest.purpose || 'Transport request'}</SmallText>
          <SmallText>{assigningRequest.pickupLocation || 'Pickup'} → {assigningRequest.destination || 'Destination'}</SmallText>
          {assigningRequest.startAt ? <SmallText>Departure {new Date(assigningRequest.startAt).toLocaleString()}</SmallText> : null}
          {assigningRequest.endAt ? <SmallText>Arrival {new Date(assigningRequest.endAt).toLocaleString()}</SmallText> : null}
          {loadingOptions ? <Loading label="Checking request availability..." /> : (
            <AvailabilityFields
              availability={availability}
              vehicleId={vehicleId}
              driverId={driverId}
              setVehicleId={setVehicleId}
              setDriverId={setDriverId}
            />
          )}
          <ActionButton title={saving ? 'Assigning...' : 'Confirm assignment'} onPress={() => void assignRequest()} disabled={saving || loadingOptions} />
          <ActionButton title="Cancel" secondary onPress={() => setAssigningRequest(null)} disabled={saving} />
        </Card>
      ) : null}

      {loading && !assignments.length ? <Loading label="Loading assignments..." /> : null}
      {assignments.map((assignment) => (
        <TripCard key={assignment._id} assignment={assignment}>
          {assignment.status === 'assigned' || assignment.status === 'completed' ? (
            <ActionButton
              title="View trip-sheet history"
              secondary
              onPress={() => router.push({ pathname: '/trip-sheets/[assignmentId]', params: { assignmentId: assignment._id } })}
            />
          ) : null}
          {assignment.status === 'pending' && assignment.type === 'request' && canReview ? (
            <>
              <ActionButton
                title="Check availability and assign"
                onPress={() => {
                  setCreateOpen(false);
                  setAssigningRequest(assignment);
                  setNotice('');
                  void loadAvailability(assignment);
                }}
                disabled={Boolean(loadingOptions)}
              />
              <ActionButton title="Reject request" danger onPress={() => updateStatus(assignment, 'rejected')} />
            </>
          ) : null}
          {assignment.status === 'pending' && assignment.type === 'availability' && canReview ? (
            <>
              <ActionButton title="Approve assignment" onPress={() => void api.patch(`/vehicle-assignments/${assignment._id}/approve`).then(() => { setNotice('Assignment approved.'); return load(); }).catch((reviewError: unknown) => setError(getErrorMessage(reviewError)))} />
              <ActionButton title="Reject assignment" danger onPress={() => updateStatus(assignment, 'rejected')} />
            </>
          ) : null}
          {assignment.status === 'assigned' && canManage ? (
            <>
              <ActionButton title="Mark completed" onPress={() => updateStatus(assignment, 'completed')} />
              <ActionButton title="Cancel assignment" danger onPress={() => updateStatus(assignment, 'cancelled')} />
            </>
          ) : null}
        </TripCard>
      ))}
      {!loading && assignments.length === 0 ? <Card><SmallText>No assignments yet.</SmallText></Card> : null}
      <Pagination
        page={pagination.page}
        pages={pagination.pages}
        total={pagination.total}
        limit={PAGE_SIZE}
        onChange={(page) => setFilter('page', page)}
        disabled={loading}
      />
    </Screen>
  );
}

function AvailabilityFields({
  availability,
  vehicleId,
  driverId,
  setVehicleId,
  setDriverId,
}: {
  availability: Availability;
  vehicleId: string;
  driverId: string;
  setVehicleId: (id: string) => void;
  setDriverId: (id: string) => void;
}) {
  return (
    <>
      {availability.vehicles.length ? (
        <ChoiceField
          label="Available vehicle"
          value={vehicleId}
          options={availability.vehicles.map((vehicle) => [vehicle._id, `${vehicle.regNo} · ${vehicle.seatingCapacity} seats`] as const)}
          onChange={setVehicleId}
          required
        />
      ) : <SmallText>No available vehicles.</SmallText>}
      {availability.drivers.length ? (
        <ChoiceField
          label="Available driver"
          value={driverId}
          options={availability.drivers.map((driver) => [driver._id, driver.name] as const)}
          onChange={setDriverId}
          required
        />
      ) : <SmallText>No licensed drivers available.</SmallText>}
    </>
  );
}
