import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ActionButton, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../../components/ui';
import api, { getErrorMessage } from '../../lib/api';
import { COLORS } from '../../lib/constants';
import type { Assignment } from '../../lib/types';
import { TripCard, TripSheetCard } from '../../components/TripVisuals';

type TripSheet = {
  _id: string;
  startOdometer: number;
  endOdometer: number;
  fuelConsumed?: number;
  notes?: string;
  submittedAt: string;
  tripStartAt?: string;
  tripEndAt?: string;
  vehicle?: { regNo: string };
  driver?: { name: string };
};

type TripSheetResponse = {
  assignment: Assignment;
  data: TripSheet[];
  pagination: { page: number; pages: number; total: number; limit: number };
};

const PAGE_SIZE = 10;

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

export default function TripSheetsScreen() {
  const params = useLocalSearchParams<{ assignmentId: string | string[] }>();
  const assignmentParam = Array.isArray(params.assignmentId) ? params.assignmentId[0] : params.assignmentId;
  const assignmentId = typeof assignmentParam === 'string' ? assignmentParam.trim() : '';

  const [pageState, setPageState] = useState({ assignmentId, page: 1 });
  const page = pageState.assignmentId === assignmentId ? pageState.page : 1;
  const [response, setResponse] = useState<TripSheetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestController = useRef<AbortController | null>(null);

  const changePage = useCallback((nextPage: number) => {
    setPageState({ assignmentId, page: nextPage });
  }, [assignmentId]);

  const load = useCallback(async () => {
    requestController.current?.abort();
    requestController.current = null;

    if (!assignmentId) {
      setError('Assignment identifier is missing.');
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    requestController.current = controller;
    setLoading(true);
    setError('');

    try {
      const { data } = await api.get<TripSheetResponse>(
        `/vehicle-assignments/${encodeURIComponent(assignmentId)}/trip-sheets`,
        { params: { page, limit: PAGE_SIZE }, signal: controller.signal }
      );
      if (!controller.signal.aborted) setResponse(data);
    } catch (loadError: unknown) {
      if (!controller.signal.aborted) setError(getErrorMessage(loadError));
    } finally {
      if (requestController.current === controller) {
        requestController.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
  }, [assignmentId, page]);

  useEffect(() => {
    // Load external data when the assignment or page changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => {
      requestController.current?.abort();
      requestController.current = null;
    };
  }, [load]);

  const currentResponse = response?.assignment._id === assignmentId ? response : null;
  const tripSheets = currentResponse?.data ?? [];
  const pagination = currentResponse?.pagination;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <Heading title="Trip-sheet history" subtitle="Submitted odometer, fuel, and trip details." />
      {error ? <Notice>{error}</Notice> : null}
      {currentResponse ? <TripCard assignment={currentResponse.assignment} /> : null}
      {loading && !currentResponse ? <Loading label="Loading trip sheets..." /> : null}
      {loading && currentResponse ? <SmallText>Updating trip-sheet history...</SmallText> : null}
      {tripSheets.map((entry) => (
        <TripSheetCard key={entry._id}>
          <View style={styles.historyHeader}>
            <View style={styles.headerText}>
              <Text style={styles.historyTitle}>
                {entry.vehicle?.regNo || 'Vehicle'} · {entry.driver?.name || 'Driver'}
              </Text>
              <SmallText>Submitted {formatDateTime(entry.submittedAt)}</SmallText>
            </View>
            <View style={styles.sheetId}>
              <Text style={styles.sheetIdText}>SHEET</Text>
            </View>
          </View>
          {entry.tripStartAt || entry.tripEndAt ? (
            <View style={styles.scheduleRow}>
              {entry.tripStartAt ? (
                <View style={styles.scheduleCell}>
                  <Text style={styles.metricLabel}>TRIP START</Text>
                  <Text style={styles.metricValue}>{formatDateTime(entry.tripStartAt)}</Text>
                </View>
              ) : null}
              {entry.tripEndAt ? (
                <View style={styles.scheduleCell}>
                  <Text style={styles.metricLabel}>TRIP END</Text>
                  <Text style={styles.metricValue}>{formatDateTime(entry.tripEndAt)}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={styles.odometerRow}>
            <View style={styles.odometerCell}>
              <Text style={styles.metricLabel}>DISTANCE</Text>
              <Text style={styles.distanceValue}>
                {Math.max(entry.endOdometer - entry.startOdometer, 0).toLocaleString('en-IN')} km
              </Text>
            </View>
            <View style={styles.odometerCell}>
              <Text style={styles.metricLabel}>ODOMETER</Text>
              <Text style={styles.metricValue}>
                {entry.startOdometer.toLocaleString('en-IN')} → {entry.endOdometer.toLocaleString('en-IN')} km
              </Text>
            </View>
          </View>
          {entry.fuelConsumed != null ? <SmallText>Fuel consumed · {entry.fuelConsumed} L</SmallText> : null}
          {entry.notes ? (
            <View style={styles.notes}>
              <Text style={styles.metricLabel}>DRIVER NOTES</Text>
              <Text style={styles.noteText}>{entry.notes}</Text>
            </View>
          ) : null}
        </TripSheetCard>
      ))}
      {!loading && currentResponse && tripSheets.length === 0 ? (
        <TripSheetCard>
          <SmallText>No trip sheets submitted for this assignment.</SmallText>
        </TripSheetCard>
      ) : null}
      {pagination ? (
        <Pagination
          page={pagination.page}
          pages={pagination.pages}
          total={pagination.total}
          limit={pagination.limit}
          onChange={changePage}
          disabled={loading}
        />
      ) : null}
      <ActionButton
        title={error ? 'Try again' : 'Refresh history'}
        secondary
        onPress={() => void load()}
        disabled={loading || !assignmentId}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  historyHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, gap: 4 },
  historyTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  sheetId: { borderRadius: 8, backgroundColor: '#f1f4f5', paddingHorizontal: 8, paddingVertical: 5 },
  sheetIdText: { color: COLORS.muted, fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  scheduleRow: { flexDirection: 'row', gap: 12 },
  scheduleCell: { flex: 1, gap: 4 },
  odometerRow: { flexDirection: 'row', gap: 10 },
  odometerCell: { flex: 1, borderRadius: 10, backgroundColor: '#f5f7f8', padding: 10, gap: 5 },
  metricLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  metricValue: { color: COLORS.ink, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  distanceValue: { color: COLORS.green, fontSize: 17, fontWeight: '900' },
  notes: { borderLeftWidth: 3, borderLeftColor: COLORS.accent, paddingLeft: 10, gap: 4 },
  noteText: { color: COLORS.ink, fontSize: 13, lineHeight: 19 },
});
