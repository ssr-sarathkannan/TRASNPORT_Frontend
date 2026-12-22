import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { useOfflineQueue } from '../auth/OfflineQueueProvider';
import { ActionButton, Card, ChoiceField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import { OfflineQueueStatus } from '../components/OfflineQueueStatus';
import api, { API_URL, getAccessToken, getErrorMessage } from '../lib/api';
import { COLORS } from '../lib/constants';
import { isRetryableQueueError } from '../lib/offlineQueuePolicy';
import type { AdvanceRequest, Assignment, PageResult } from '../lib/types';
import { isManager } from '../lib/types';

type AdvanceForm = { assignmentId: string; destination: string; distanceKm: string; requestedAmount: string; purpose: string };
type ReviewForm = { amount: string; note: string };
const emptyForm = (): AdvanceForm => ({ assignmentId: '', destination: '', distanceKm: '', requestedAmount: '', purpose: '' });
const PAGE_SIZE = 20;
const rupees = (amount?: number) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

function assignmentOf(request: AdvanceRequest) {
  return typeof request.assignment === 'string' ? null : request.assignment;
}

function vehicleOf(request: AdvanceRequest) {
  return typeof request.vehicle === 'string' ? null : request.vehicle;
}

export default function AdvancesScreen() {
  const { user } = useAuth();
  const { enqueue, complete, syncNow, syncVersion } = useOfflineQueue();
  const { assignmentId: assignmentIdParam } = useLocalSearchParams<{ assignmentId?: string | string[] }>();
  const requestedAssignmentId = Array.isArray(assignmentIdParam) ? assignmentIdParam[0] : assignmentIdParam;
  const canReview = isManager(user?.role) || user?.canApproveTransport === true;
  const driver = user?.role === 'driver';
  const [requests, setRequests] = useState<AdvanceRequest[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [form, setForm] = useState<AdvanceForm>(() => ({ ...emptyForm(), assignmentId: requestedAssignmentId || '' }));
  const [reviewForms, setReviewForms] = useState<Record<string, ReviewForm>>({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [proof, setProof] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(Boolean(requestedAssignmentId));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!canReview && !driver) return undefined;
    let active = true;
    const fetchData = async () => {
      try {
        const requestResult = await api.get<PageResult<AdvanceRequest>>('/advance-requests', {
          params: { page, limit: PAGE_SIZE },
        });
        if (requestResult.status === 204) {
          throw new Error('The advances API returned 204 instead of its JSON request list. Restart the backend and verify the mobile API URL.');
        }
        const tripResult = driver
          ? await api.get<PageResult<Assignment>>('/vehicle-assignments/my-trips', {
              params: { page: 1, limit: 50 },
            })
          : undefined;
        if (tripResult?.status === 204) {
          throw new Error('The trips API returned 204 instead of its JSON trip list. Restart the backend and verify the mobile API URL.');
        }
        if (!active) return;
        setRequests(requestResult.data.data);
        setPagination(requestResult.data.pagination || { page: 1, pages: 1, total: requestResult.data.data.length });
        if (tripResult) setAssignments(tripResult.data.data.filter((trip) => trip.status === 'assigned'));
        setError('');
      } catch (loadError) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchData();
    return () => {
      active = false;
    };
  }, [canReview, driver, page, refreshKey, syncVersion]);

  const refresh = async () => {
    setLoading(true);
    setRefreshKey((current) => current + 1);
  };

  const changePage = (nextPage: number) => {
    setLoading(true);
    setPage(nextPage);
  };

  const occupiedAssignments = useMemo(() => new Set(
    requests.filter((request) => request.status !== 'rejected')
      .map((request) => typeof request.assignment === 'string' ? request.assignment : request.assignment._id)
  ), [requests]);
  const eligibleAssignments = assignments.filter((trip) => !occupiedAssignments.has(trip._id));
  const selectedAssignment = assignments.find((trip) => trip._id === form.assignmentId);

  const chooseTrip = (id: string) => {
    const trip = assignments.find((candidate) => candidate._id === id);
    setForm((current) => ({ ...current, assignmentId: id, destination: trip?.destination || '' }));
  };

  const pickProof = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Allow photo-library access to attach a receipt proof image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      setError('Proof image must be 5 MB or smaller.');
      return;
    }
    setProof(asset);
    setError('');
  };

  const submit = async () => {
    const distanceKm = Number(form.distanceKm);
    const requestedAmount = Number(form.requestedAmount);
    const destination = form.destination.trim() || selectedAssignment?.destination?.trim() || '';
    if (!form.assignmentId || !destination ||
      !Number.isFinite(distanceKm) || distanceKm <= 0 ||
      !Number.isInteger(requestedAmount) || requestedAmount < 1) {
      setError('Select a trip and enter its destination, distance, and a whole-rupee amount.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const idempotencyKey = Crypto.randomUUID();
    const payload = {
      assignmentId: form.assignmentId,
      destination,
      distanceKm,
      requestedAmount,
      purpose: form.purpose.trim(),
      idempotencyKey,
    };
    try {
      await enqueue({
        method: 'post',
        path: '/advance-requests',
        payload,
        idempotencyKey,
        ...(proof && {
          file: {
            uri: proof.uri,
            name: proof.fileName || 'advance-proof.jpg',
            mimeType: proof.mimeType || 'image/jpeg',
          },
        }),
      });
      try {
        if (proof) {
          const response = await fetch(proof.uri);
          if (!response.ok) throw new Error('Unable to read the selected proof image.');
          const blob = await response.blob();
          const multipart = new FormData();
          multipart.append('assignmentId', payload.assignmentId);
          multipart.append('destination', payload.destination);
          multipart.append('distanceKm', String(payload.distanceKm));
          multipart.append('requestedAmount', String(payload.requestedAmount));
          multipart.append('purpose', payload.purpose);
          multipart.append('idempotencyKey', idempotencyKey);
          multipart.append('proof', blob, proof.fileName || 'advance-proof.jpg');
          await api.post('/advance-requests', multipart, { headers: { 'Idempotency-Key': idempotencyKey } });
        } else {
          await api.post('/advance-requests', payload, { headers: { 'Idempotency-Key': idempotencyKey } });
        }
        await complete(idempotencyKey);
        setForm(emptyForm());
        setProof(null);
        setFormOpen(false);
        setNotice('Advance request submitted. Your request receipt is ready.');
        setLoading(true);
        setRefreshKey((current) => current + 1);
      } catch (submitError) {
        if (isRetryableQueueError(submitError)) {
          setForm(emptyForm());
          setProof(null);
          setFormOpen(false);
          setNotice('No connection to the server. Your advance request is saved securely on this device and will sync automatically.');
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

  const updateReviewForm = (id: string, key: keyof ReviewForm, value: string) => {
    setReviewForms((current) => ({
      ...current,
      [id]: { amount: current[id]?.amount || '', note: current[id]?.note || '', [key]: value },
    }));
  };

  const review = async (request: AdvanceRequest, decision: 'approved' | 'rejected') => {
    const values = reviewForms[request._id] || { amount: String(request.requestedAmount), note: '' };
    const approvedAmount = values.amount ? Number(values.amount) : request.requestedAmount;
    if (decision === 'approved' && (!Number.isInteger(approvedAmount) || approvedAmount < 1)) {
      setError('Enter an approved amount as a whole number of rupees.');
      return;
    }
    setBusyId(request._id);
    setError('');
    setNotice('');
    try {
      await api.patch(`/advance-requests/${request._id}/review`, {
        decision,
        ...(decision === 'approved' && { approvedAmount }),
        note: values.note.trim(),
      });
      setReviewForms((current) => ({
        ...current,
        [request._id]: { amount: String(decision === 'approved' ? approvedAmount : request.requestedAmount), note: '' },
      }));
      setNotice(decision === 'approved' ? 'Advance approved.' : 'Advance rejected.');
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (reviewError) {
      setError(getErrorMessage(reviewError));
    } finally {
      setBusyId('');
    }
  };

  const acknowledge = async (request: AdvanceRequest) => {
    const values = reviewForms[request._id] || { amount: String(request.review?.approvedAmount || request.requestedAmount), note: '' };
    const paidAmount = values.amount ? Number(values.amount) : request.review?.approvedAmount || request.requestedAmount;
    if (!Number.isInteger(paidAmount) || paidAmount < 1) {
      setError('Enter the paid amount as a whole number of rupees.');
      return;
    }
    setBusyId(request._id);
    setError('');
    try {
      await api.patch(`/advance-requests/${request._id}/acknowledge`, { paidAmount, note: values.note.trim() });
      setNotice('Payment acknowledged and receipt recorded.');
      setLoading(true);
      setRefreshKey((current) => current + 1);
    } catch (acknowledgeError) {
      setError(getErrorMessage(acknowledgeError));
    } finally {
      setBusyId('');
    }
  };

  if (!canReview && !driver) return <Screen><Notice>This module is available to drivers and fleet managers.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <Heading
        title="Trip advances"
        subtitle={canReview ? 'Review driver requests, verify proof, and acknowledge payments.' : 'Request trip funds and keep each receipt linked to its assigned trip.'}
      />
      <OfflineQueueStatus />
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {driver ? (
        <Card>
          <Text style={styles.sectionTitle}>Request an advance</Text>
          <SmallText>Requests are available for your active assigned trips. Amounts are in Indian rupees.</SmallText>
          {!formOpen ? (
            <ActionButton title="New advance request" onPress={() => setFormOpen(true)} disabled={!eligibleAssignments.length || loading} />
          ) : (
            <>
              {eligibleAssignments.length ? (
                <ChoiceField
                  label="Assigned trip"
                  value={form.assignmentId}
                  options={eligibleAssignments.map((trip) => [
                    trip._id,
                    `${typeof trip.vehicle === 'object' ? trip.vehicle?.regNo || 'Vehicle' : 'Vehicle'} · ${trip.destination || trip.purpose || 'Assigned trip'}`,
                  ] as const)}
                  onChange={chooseTrip}
                  required
                />
              ) : <SmallText>No eligible assigned trips. A trip can have one request at a time.</SmallText>}
              <Field label="Destination" value={form.destination || selectedAssignment?.destination || ''} onChangeText={(value) => setForm((current) => ({ ...current, destination: value }))} required maxLength={160} />
              <Field label="Distance (km)" value={form.distanceKm} onChangeText={(value) => setForm((current) => ({ ...current, distanceKm: value }))} keyboardType="decimal-pad" required />
              <Field label="Advance amount (₹)" value={form.requestedAmount} onChangeText={(value) => setForm((current) => ({ ...current, requestedAmount: value }))} keyboardType="numeric" required />
              <Field label="Purpose / details (optional)" value={form.purpose} onChangeText={(value) => setForm((current) => ({ ...current, purpose: value }))} multiline maxLength={500} />
              <SmallText>{proof ? `Proof attached: ${proof.fileName || 'selected image'}` : 'Attach an optional JPG, PNG, or WebP receipt/proof image (max 5 MB).'}</SmallText>
              <ActionButton title={proof ? 'Change proof image' : 'Attach proof image'} secondary onPress={() => void pickProof()} />
              {proof ? <ActionButton title="Remove proof image" secondary onPress={() => setProof(null)} /> : null}
              <ActionButton title={saving ? 'Submitting...' : 'Submit and generate receipt'} onPress={() => void submit()} disabled={saving || !eligibleAssignments.length} />
              <ActionButton title="Cancel" secondary onPress={() => { setFormOpen(false); setForm(emptyForm()); setProof(null); }} disabled={saving} />
            </>
          )}
          {!loading && !eligibleAssignments.length ? (
            <SmallText>No active assigned trip is available for a new advance. Refresh or ask an administrator to assign you to the trip first.</SmallText>
          ) : null}
        </Card>
      ) : null}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>{canReview ? 'Advance requests' : 'My requests and receipts'}</Text>
        <SmallText>{pagination.total} total</SmallText>
      </View>
      {loading && requests.length === 0 ? <Loading label="Loading advance requests..." /> : null}
      {requests.map((request) => {
        const trip = assignmentOf(request);
        const vehicle = vehicleOf(request);
        const reviewValues = reviewForms[request._id] || {
          amount: String(request.status === 'approved' ? request.review?.approvedAmount || request.requestedAmount : request.requestedAmount),
          note: '',
        };
        const proofUri = request.proof?.filename ? `${API_URL}/advance-requests/${request._id}/proof` : '';
        const token = getAccessToken();
        return (
          <Card key={request._id}>
            <View style={styles.cardHeader}>
              <Text style={styles.sectionTitle}>{request.requestReceipt.reference}</Text>
              <Text style={[styles.status, statusStyles[request.status]]}>{request.status.toUpperCase()}</Text>
            </View>
            {canReview && typeof request.driver === 'object' ? <SmallText>Driver: {request.driver.name} · {request.driver.phone}</SmallText> : null}
            <SmallText>Vehicle: {vehicle?.regNo || 'Not available'} · {trip?.purpose || 'Assigned trip'}</SmallText>
            <SmallText>Destination: {request.destination} · {request.distanceKm.toLocaleString('en-IN')} km</SmallText>
            <SmallText>Requested: {rupees(request.requestedAmount)}{request.review?.approvedAmount ? ` · Approved: ${rupees(request.review.approvedAmount)}` : ''}</SmallText>
            {request.purpose ? <SmallText>Purpose: {request.purpose}</SmallText> : null}
            <SmallText>Receipt generated: {new Date(request.requestReceipt.issuedAt).toLocaleString('en-IN')}</SmallText>
            {request.proof?.filename ? (
              <View style={styles.proofSection}>
                <SmallText>Uploaded proof (verify manually if needed):</SmallText>
                <Image
                  accessibilityLabel="Uploaded advance proof"
                  source={{ uri: proofUri, ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) }}
                  style={styles.proofImage}
                  resizeMode="contain"
                />
              </View>
            ) : <SmallText>No proof image uploaded.</SmallText>}
            {request.review?.note ? <SmallText>Review note: {request.review.note}</SmallText> : null}
            {request.acknowledgement?.receiptReference ? (
              <Card>
                <Text style={styles.sectionTitle}>Payment receipt {request.acknowledgement.receiptReference}</Text>
                <SmallText>Acknowledged amount: {rupees(request.acknowledgement.paidAmount)}</SmallText>
                <SmallText>Date: {request.acknowledgement.acknowledgedAt ? new Date(request.acknowledgement.acknowledgedAt).toLocaleString('en-IN') : 'Not recorded'}</SmallText>
              </Card>
            ) : null}
            {canReview && request.status === 'pending' ? (
              <>
                <Field label="Approve amount (₹)" value={reviewValues.amount} onChangeText={(value) => updateReviewForm(request._id, 'amount', value)} keyboardType="numeric" />
                <Field label="Review note (optional)" value={reviewValues.note} onChangeText={(value) => updateReviewForm(request._id, 'note', value)} multiline maxLength={500} />
                <ActionButton title={busyId === request._id ? 'Saving...' : 'Approve request'} onPress={() => void review(request, 'approved')} disabled={busyId === request._id} />
                <ActionButton title="Reject request" danger onPress={() => void review(request, 'rejected')} disabled={busyId === request._id} />
              </>
            ) : null}
            {canReview && request.status === 'approved' ? (
              <>
                <Field label="Paid amount (₹)" value={reviewValues.amount} onChangeText={(value) => updateReviewForm(request._id, 'amount', value)} keyboardType="numeric" />
                <Field label="Acknowledgement note (optional)" value={reviewValues.note} onChangeText={(value) => updateReviewForm(request._id, 'note', value)} multiline maxLength={500} />
                <ActionButton title={busyId === request._id ? 'Saving...' : 'Acknowledge payment'} onPress={() => void acknowledge(request)} disabled={busyId === request._id} />
              </>
            ) : null}
            {request.status === 'rejected' ? <SmallText>Rejected. You may submit a new request for this trip.</SmallText> : null}
            {request.status === 'acknowledged' ? <SmallText>Payment receipt acknowledged and saved.</SmallText> : null}
            {Platform.OS === 'web' ? (
              <Pressable accessibilityRole="button" onPress={() => window.print()} style={styles.printButton}>
                <Text style={styles.printText}>Print request receipt</Text>
              </Pressable>
            ) : null}
          </Card>
        );
      })}
      {!loading && requests.length === 0 ? <Card><SmallText>No advance requests found.</SmallText></Card> : null}
      <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={PAGE_SIZE} onChange={changePage} disabled={loading} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  status: { overflow: 'hidden', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, fontSize: 11, fontWeight: '800' },
  proofSection: { gap: 8 },
  proofImage: { width: '100%', height: 220, borderRadius: 10, backgroundColor: COLORS.canvas },
  printButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: COLORS.canvas },
  printText: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
});

const statusStyles: Record<AdvanceRequest['status'], { color: string; backgroundColor: string }> = {
  pending: { color: '#765500', backgroundColor: '#fff7df' },
  approved: { color: COLORS.blue, backgroundColor: '#eaf1ff' },
  rejected: { color: COLORS.red, backgroundColor: '#fff2f0' },
  acknowledged: { color: COLORS.green, backgroundColor: '#eaf7ef' },
};
