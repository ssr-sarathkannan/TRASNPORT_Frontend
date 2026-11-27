import { useCallback, useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useAuth } from '../auth/AuthProvider';
import { useOfflineQueue } from '../auth/OfflineQueueProvider';
import { ActionButton, Card, ChoiceField, DateTimeField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import { OfflineQueueStatus } from '../components/OfflineQueueStatus';
import api, { getErrorMessage } from '../lib/api';
import { COLORS, VEHICLE_TYPES } from '../lib/constants';
import type { Assignment, PageResult } from '../lib/types';
import { TripCard, TRIP_STATUS_OPTIONS } from '../components/TripVisuals';
import { isRetryableQueueError } from '../lib/offlineQueuePolicy';

type RequestForm = {
  startAt: string;
  endAt: string;
  purpose: string;
  preferredVehicleType: string;
  pickupLocation: string;
  destination: string;
  passengerCount: string;
  notes: string;
};

const asLocalInput = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const newRequest = (): RequestForm => {
  const start = new Date(Date.now() + 60 * 60 * 1000);
  start.setSeconds(0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    startAt: asLocalInput(start),
    endAt: asLocalInput(end),
    purpose: '',
    preferredVehicleType: '',
    pickupLocation: '',
    destination: '',
    passengerCount: '1',
    notes: '',
  };
};

const PAGE_SIZE = 20;

export default function RequestsScreen() {
  const { user } = useAuth();
  const { enqueue, complete, syncNow, syncVersion } = useOfflineQueue();
  const [form, setForm] = useState<RequestForm>(newRequest);
  const [requests, setRequests] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<PageResult<Assignment>>('/vehicle-assignments', {
        params: {
          page,
          limit: PAGE_SIZE,
          search: searchQuery || undefined,
          status: status || undefined,
        },
      });
      setRequests(data.data);
      setPagination(data.pagination || { page: 1, pages: 1, total: data.data.length });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery, status]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, syncVersion]);

  const update = (key: keyof RequestForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    const start = new Date(form.startAt);
    const end = new Date(form.endAt);
    const passengers = Number(form.passengerCount);
    if (!form.purpose.trim() || !form.pickupLocation.trim() || !form.destination.trim()) {
      setError('Purpose, pickup location, and destination are required.');
      return;
    }
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start <= new Date() || end <= start) {
      setError('Enter a future start time and an end time after the start.');
      return;
    }
    if (!Number.isInteger(passengers) || passengers < 1 || passengers > 100) {
      setError('Passenger count must be between 1 and 100.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const idempotencyKey = Crypto.randomUUID();
    const payload = {
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      purpose: form.purpose.trim(),
      preferredVehicleType: form.preferredVehicleType || undefined,
      pickupLocation: form.pickupLocation.trim(),
      destination: form.destination.trim(),
      passengerCount: passengers,
      notes: form.notes.trim() || undefined,
      idempotencyKey,
    };
    try {
      const path = '/vehicle-assignments';
      await enqueue({ method: 'post', path, payload, idempotencyKey });
      try {
        await api.post(path, payload, { headers: { 'Idempotency-Key': idempotencyKey } });
        await complete(idempotencyKey);
        setForm(newRequest());
        setNotice('Your transport request has been submitted.');
        await load();
      } catch (submitError) {
        if (isRetryableQueueError(submitError)) {
          setForm(newRequest());
          setNotice('No connection to the server. Your vehicle request is saved securely on this device and will sync automatically.');
          await syncNow();
        } else {
          await complete(idempotencyKey);
          setError(getErrorMessage(submitError));
        }
      }
    } catch (queueError) {
      setError(getErrorMessage(queueError));
    } finally {
      setSaving(false);
    }
  };

  const cancel = (request: Assignment) => {
    Alert.alert('Cancel request?', 'This will cancel your pending vehicle request.', [
      { text: 'Keep request', style: 'cancel' },
      {
        text: 'Cancel request',
        style: 'destructive',
        onPress: () => {
          const idempotencyKey = Crypto.randomUUID();
          const payload = { status: 'cancelled' as const };
          const path = `/vehicle-assignments/${request._id}/status`;
          void (async () => {
            try {
              await enqueue({ method: 'patch', path, payload, idempotencyKey });
            } catch (queueError) {
              setError(getErrorMessage(queueError));
              return;
            }
            try {
              await api.patch(path, payload, { headers: { 'Idempotency-Key': idempotencyKey } });
              await complete(idempotencyKey);
              setNotice('Your pending request was cancelled.');
              await load();
            } catch (cancelError: unknown) {
              if (!isRetryableQueueError(cancelError)) {
                await complete(idempotencyKey);
                setError(getErrorMessage(cancelError));
                return;
              }
              setNotice('No connection to the server. Your cancellation is queued and will sync automatically.');
              await syncNow();
            }
          })();
        },
      },
    ]);
  };

  if (user?.role !== 'transport_user') return <Screen><Notice>This page is for transport users.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <Heading title="Vehicle requests" subtitle="Submit a request and track the transport officer's response." />
      <OfflineQueueStatus />
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <Card>
        <Text style={{ color: COLORS.ink, fontSize: 18, fontWeight: '800' }}>Plan a transport request</Text>
        <SmallText>Provide the route, schedule, and passenger details for your booking.</SmallText>
        <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>BOOKING DETAILS</Text>
        <Field label="Purpose" value={form.purpose} onChangeText={(v) => update('purpose', v)} placeholder="Reason for transport" required />
        <ChoiceField
          label="Preferred vehicle type"
          value={form.preferredVehicleType}
          options={[['', 'No preference'], ...VEHICLE_TYPES]}
          onChange={(v) => update('preferredVehicleType', v)}
        />
        <Field label="Passenger count" value={form.passengerCount} onChangeText={(v) => update('passengerCount', v)} keyboardType="numeric" required />
        <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>ROUTE & SCHEDULE</Text>
        <Field label="Pickup location" value={form.pickupLocation} onChangeText={(v) => update('pickupLocation', v)} placeholder="Starting point" required />
        <Field label="Destination" value={form.destination} onChangeText={(v) => update('destination', v)} placeholder="Where are you going?" required />
        <DateTimeField label="Departure" value={form.startAt} onChangeText={(v) => update('startAt', v)} mode="datetime" required clearable />
        <DateTimeField label="Arrival" value={form.endAt} onChangeText={(v) => update('endAt', v)} mode="datetime" required clearable />
        <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>ADDITIONAL INFORMATION</Text>
        <Field label="Additional notes" value={form.notes} onChangeText={(v) => update('notes', v)} multiline />
        <ActionButton title={saving ? 'Submitting...' : 'Submit request'} onPress={() => void submit()} disabled={saving} />
      </Card>

      <Heading title="My bookings" subtitle={`${pagination.total} request(s)`} />
      <Card>
        <Text style={{ color: COLORS.ink, fontWeight: '800' }}>Find a booking</Text>
        <Field
          label="Search"
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Purpose, pickup, or destination"
        />
        <ChoiceField
          label="Trip status"
          value={status}
          options={TRIP_STATUS_OPTIONS}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
        {search || status ? (
          <ActionButton
            title="Clear filters"
            secondary
            onPress={() => {
              setSearch('');
              setStatus('');
              setPage(1);
            }}
          />
        ) : null}
      </Card>
      {loading && !requests.length ? <Loading label="Loading requests..." /> : null}
      {requests.map((request) => (
          <TripCard key={request._id} assignment={request}>
            {request.status === 'pending' ? <ActionButton title="Cancel request" danger onPress={() => cancel(request)} /> : null}
          </TripCard>
      ))}
      {!loading && requests.length === 0 ? <Card><SmallText>{searchQuery || status ? 'No bookings match these filters.' : 'No requests yet.'}</SmallText></Card> : null}
      <Pagination
        page={pagination.page}
        pages={pagination.pages}
        total={pagination.total}
        limit={PAGE_SIZE}
        onChange={setPage}
        disabled={loading}
      />
    </Screen>
  );
}
