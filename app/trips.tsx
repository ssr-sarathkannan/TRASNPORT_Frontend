import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { useOfflineQueue } from '../auth/OfflineQueueProvider';
import { ActionButton, Card, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import { OfflineQueueStatus } from '../components/OfflineQueueStatus';
import { TripCard } from '../components/TripVisuals';
import api, { getErrorMessage } from '../lib/api';
import { COLORS } from '../lib/constants';
import { isRetryableQueueError } from '../lib/offlineQueuePolicy';
import type { Assignment, PageResult } from '../lib/types';

type TripForm = { startOdometer: string; endOdometer: string; fuelConsumed: string; notes: string };
const PAGE_SIZE = 10;

const blankTrip = (): TripForm => ({ startOdometer: '', endOdometer: '', fuelConsumed: '', notes: '' });

export default function TripsScreen() {
  const { user } = useAuth();
  const { enqueue, complete, syncNow, syncVersion } = useOfflineQueue();
  const [trips, setTrips] = useState<Assignment[]>([]);
  const [forms, setForms] = useState<Record<string, TripForm>>({});
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<PageResult<Assignment>>('/vehicle-assignments/my-trips', {
        params: { page, limit: PAGE_SIZE },
      });
      setTrips(data.data);
      setPagination(data.pagination || { page: 1, pages: 1, total: data.data.length });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, syncVersion]);

  const updateForm = (id: string, key: keyof TripForm, value: string) => {
    setForms((current) => ({ ...current, [id]: { ...(current[id] || blankTrip()), [key]: value } }));
  };

  const submit = async (trip: Assignment) => {
    const form = forms[trip._id] || blankTrip();
    const start = Number(form.startOdometer);
    const end = Number(form.endOdometer);
    const fuel = form.fuelConsumed === '' ? undefined : Number(form.fuelConsumed);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > 99999999) {
      setError('Enter valid odometer readings; the ending reading must be at least the starting reading.');
      return;
    }
    if (fuel !== undefined && (!Number.isFinite(fuel) || fuel < 0 || fuel > 100000)) {
      setError('Fuel consumed must be between 0 and 100,000 litres.');
      return;
    }
    if (form.notes.length > 1000) {
      setError('Trip notes must be 1,000 characters or fewer.');
      return;
    }

    setSavingId(trip._id);
    setError('');
    setNotice('');
    const idempotencyKey = Crypto.randomUUID();
    const payload = {
      startOdometer: start,
      endOdometer: end,
      ...(fuel !== undefined ? { fuelConsumed: fuel } : {}),
      notes: form.notes.trim(),
      idempotencyKey,
    };
    try {
      const path = `/vehicle-assignments/${trip._id}/trip-sheets`;
      await enqueue({ method: 'post', path, payload, idempotencyKey });
      try {
        await api.post(path, payload, { headers: { 'Idempotency-Key': idempotencyKey } });
        await complete(idempotencyKey);
        setForms((current) => ({ ...current, [trip._id]: blankTrip() }));
        setNotice('Trip sheet saved.');
        await load();
      } catch (submitError) {
        if (isRetryableQueueError(submitError)) {
          setForms((current) => ({ ...current, [trip._id]: blankTrip() }));
          setNotice('No connection to the server. Your trip sheet is saved securely on this device and will sync automatically.');
          await syncNow();
        } else {
          await complete(idempotencyKey);
          setError(getErrorMessage(submitError));
        }
      }
    } catch (queueError) {
      setError(getErrorMessage(queueError));
    } finally {
      setSavingId('');
    }
  };

  if (user?.role !== 'driver') return <Screen><Notice>This page is for drivers.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <Heading title="My trips" subtitle="Review assignments and submit a daily trip sheet." />
      <OfflineQueueStatus />
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {loading && !trips.length ? <Loading label="Loading your trips..." /> : null}
      {trips.map((trip) => {
        const form = forms[trip._id] || blankTrip();
        return (
          <TripCard key={trip._id} assignment={trip}>
            {trip.status === 'assigned' ? (
              <>
                <ActionButton
                  title="Request trip advance"
                  secondary
                  onPress={() => router.push({ pathname: '/advances', params: { assignmentId: trip._id } })}
                />
                <Text style={{ color: COLORS.ink, fontSize: 15, fontWeight: '800' }}>Submit trip sheet</Text>
                <SmallText>Record the odometer, fuel usage, and notes for this active trip.</SmallText>
                <Field label="Starting odometer (km)" value={form.startOdometer} onChangeText={(v) => updateForm(trip._id, 'startOdometer', v)} keyboardType="numeric" />
                <Field label="Ending odometer (km)" value={form.endOdometer} onChangeText={(v) => updateForm(trip._id, 'endOdometer', v)} keyboardType="numeric" />
                <Field label="Fuel used (litres), optional" value={form.fuelConsumed} onChangeText={(v) => updateForm(trip._id, 'fuelConsumed', v)} keyboardType="decimal-pad" />
                <Field label="Notes, optional" value={form.notes} onChangeText={(v) => updateForm(trip._id, 'notes', v)} multiline />
                <ActionButton title={savingId === trip._id ? 'Saving...' : 'Save trip sheet'} onPress={() => void submit(trip)} disabled={savingId === trip._id} />
              </>
            ) : null}
            <ActionButton
              title="View trip-sheet history"
              secondary
              onPress={() => router.push({ pathname: '/trip-sheets/[assignmentId]', params: { assignmentId: trip._id } })}
            />
          </TripCard>
        );
      })}
      {!loading && trips.length === 0 ? <Card><SmallText>No trips assigned yet.</SmallText></Card> : null}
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
