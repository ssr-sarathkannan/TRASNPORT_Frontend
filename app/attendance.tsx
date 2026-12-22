import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, DateTimeField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import api, { getErrorMessage } from '../lib/api';
import { COLORS } from '../lib/constants';
import type { AttendanceHistoryItem, LeaveRequest, PageResult, User } from '../lib/types';
import { isManager } from '../lib/types';

const PAGE_SIZE = 30;

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function defaultFromDate() {
  const date = new Date();
  date.setDate(date.getDate() - 29);
  return localDateKey(date);
}

function formatTime(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function driverName(driver: User | string) {
  return typeof driver === 'string' ? 'Driver' : driver.name;
}

export default function AttendanceScreen() {
  const { user } = useAuth();
  const manager = isManager(user?.role);
  const [from, setFrom] = useState(defaultFromDate);
  const [to, setTo] = useState(() => localDateKey(new Date()));
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<AttendanceHistoryItem[]>([]);
  const [summary, setSummary] = useState({ present: 0, late: 0, overtimeMinutes: 0, absent: 0, onLeave: 0, offDay: 0 });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [leaveStart, setLeaveStart] = useState(() => localDateKey(new Date()));
  const [leaveEnd, setLeaveEnd] = useState(() => localDateKey(new Date()));
  const [leaveReason, setLeaveReason] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<{
        data: AttendanceHistoryItem[];
        summary: typeof summary;
        pagination?: { page: number; pages: number; total: number };
      }>('/attendance/history', { params: { from, to, page, limit: PAGE_SIZE } });
      setRows(data.data);
      setSummary(data.summary);
      setPagination(data.pagination || { page: 1, pages: 1, total: data.data.length });
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [from, page, to]);

  const loadLeaves = useCallback(async () => {
    try {
      const { data } = await api.get<PageResult<LeaveRequest>>('/leave-requests', {
        params: { page: 1, limit: 100, ...(manager ? { status: 'pending' } : {}) },
      });
      setLeaveRequests(data.data);
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    }
  }, [manager]);

  const refresh = useCallback(async () => {
    await Promise.all([loadHistory(), loadLeaves()]);
  }, [loadHistory, loadLeaves]);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  const updateRange = () => {
    setPage(1);
    void loadHistory();
  };

  const exportReport = async (format: 'csv' | 'pdf') => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.get<ArrayBuffer>('/attendance/export', {
        params: { from, to, format },
        responseType: 'arraybuffer',
      });
      const extension = format;
      const file = new File(Paths.cache, `attendance-${from}-to-${to}.${extension}`);
      await file.write(data);
      const available = await Sharing.isAvailableAsync();
      if (!available) throw new Error('File sharing is not available on this device.');
      await Sharing.shareAsync(file.uri, {
        mimeType: format === 'pdf' ? 'application/pdf' : 'text/csv',
        dialogTitle: 'Share attendance report',
      });
      setNotice(`${format.toUpperCase()} report is ready to share.`);
    } catch (exportError: unknown) {
      setError(getErrorMessage(exportError));
    } finally {
      setSaving(false);
    }
  };

  const submitLeave = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.post<{ message: string }>('/leave-requests', {
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason,
      });
      setNotice(data.message);
      setLeaveReason('');
      await loadLeaves();
    } catch (submitError: unknown) {
      setError(getErrorMessage(submitError));
    } finally {
      setSaving(false);
    }
  };

  const reviewLeave = async (leave: LeaveRequest, status: 'approved' | 'rejected') => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.patch<{ message: string }>(`/leave-requests/${leave._id}/review`, { status });
      setNotice(data.message);
      await loadLeaves();
      await loadHistory();
    } catch (reviewError: unknown) {
      setError(getErrorMessage(reviewError));
    } finally {
      setSaving(false);
    }
  };

  if (!user) return <Loading />;

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <Heading
        title={manager ? 'Attendance reports' : 'My attendance'}
        subtitle={manager
          ? 'Review daily presence, late arrivals, and driver leave requests.'
          : 'Review your attendance history and request leave.'}
      />
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <Card>
        <Heading title="Attendance history" subtitle="Select up to 90 days. Reports use the configured attendance timezone." />
        <DateTimeField label="From" value={from} onChangeText={(value) => { setFrom(value); setPage(1); }} />
        <DateTimeField label="To" value={to} onChangeText={(value) => { setTo(value); setPage(1); }} />
        <ActionButton title="Load report" secondary onPress={updateRange} disabled={loading} />
        {manager ? (
          <View style={styles.exportButtons}>
            <ActionButton title={saving ? 'Preparing...' : 'Export CSV'} onPress={() => void exportReport('csv')} disabled={saving} />
            <ActionButton title={saving ? 'Preparing...' : 'Export PDF'} secondary onPress={() => void exportReport('pdf')} disabled={saving} />
          </View>
        ) : null}
        <View style={styles.summaryGrid}>
          <Summary label="Present" value={summary.present} color={COLORS.green} />
          <Summary label="Late" value={summary.late} color={COLORS.accent} />
          <Summary label="Overtime min" value={summary.overtimeMinutes} color={COLORS.blue} />
          <Summary label="Absent" value={summary.absent} color={COLORS.red} />
          <Summary label="On leave" value={summary.onLeave} color={COLORS.blue} />
        </View>
      </Card>

      {loading && !rows.length ? <Loading label="Loading attendance history..." /> : null}
      {rows.map((row) => (
        <Card key={`${row.date}-${row.driver._id}`}>
          <View style={styles.rowHeader}>
            <View style={styles.rowMain}>
              <Text style={styles.driverName}>{row.driver.name}</Text>
              <SmallText>{row.date}{row.driver.phone ? ` · ${row.driver.phone}` : ''}</SmallText>
            </View>
            <Text style={[styles.status, row.status === 'absent' && styles.absent, row.isLate && styles.late]}>
              {row.status === 'on_leave' ? 'On leave' : row.status === 'off_day' ? 'Off day' : row.status === 'not_due' ? 'Not due' : row.isLate ? 'Late' : row.status}
            </Text>
          </View>
          {row.status === 'present' ? (
            <SmallText>
              Clock-in {formatTime(row.clockInAt)} · Clock-out {formatTime(row.clockOutAt)}
              {row.isLate ? ` · ${row.lateMinutes} minutes after shift start` : ''}
              {row.overtimeMinutes ? ` · ${row.overtimeMinutes} overtime minutes` : ''}
            </SmallText>
          ) : null}
          {row.status === 'on_leave' && row.leaveReason ? <SmallText>Leave reason: {row.leaveReason}</SmallText> : null}
        </Card>
      ))}
      {!loading && rows.length === 0 ? <Card><SmallText>No attendance entries were found for this date range.</SmallText></Card> : null}
      <Pagination
        page={pagination.page}
        pages={pagination.pages}
        total={pagination.total}
        limit={PAGE_SIZE}
        onChange={setPage}
        disabled={loading}
      />

      {manager ? (
        <Card>
          <Heading title="Leave requests" subtitle="Approve or reject pending driver requests." />
          {!leaveRequests.length ? <SmallText>No pending leave requests.</SmallText> : null}
          {leaveRequests.map((leave) => (
            <View key={leave._id} style={styles.leaveRow}>
              <Text style={styles.driverName}>{driverName(leave.driver)} · {leave.startDate} to {leave.endDate}</Text>
              <SmallText>{leave.reason}</SmallText>
              <View style={styles.leaveActions}>
                <ActionButton title="Approve" onPress={() => void reviewLeave(leave, 'approved')} disabled={saving} />
                <ActionButton title="Reject" danger secondary onPress={() => void reviewLeave(leave, 'rejected')} disabled={saving} />
              </View>
            </View>
          ))}
        </Card>
      ) : (
        <>
          <Card>
            <Heading title="Request leave" subtitle="Requests are reviewed by an administrator or transport officer." />
            <DateTimeField label="Leave starts" value={leaveStart} onChangeText={setLeaveStart} />
            <DateTimeField label="Leave ends" value={leaveEnd} onChangeText={setLeaveEnd} />
            <Field label="Reason" value={leaveReason} onChangeText={setLeaveReason} multiline maxLength={500} required />
            <ActionButton title={saving ? 'Submitting...' : 'Submit leave request'} onPress={() => void submitLeave()} disabled={saving} />
          </Card>
          <Card>
            <Heading title="My leave requests" />
            {!leaveRequests.length ? <SmallText>No leave requests yet.</SmallText> : null}
            {leaveRequests.map((leave) => (
              <View key={leave._id} style={styles.leaveRow}>
                <Text style={styles.driverName}>{leave.startDate} to {leave.endDate} · {leave.status}</Text>
                <SmallText>{leave.reason}</SmallText>
                {leave.reviewNote ? <SmallText>Review note: {leave.reviewNote}</SmallText> : null}
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

function Summary({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.summary}>
      <Text style={[styles.summaryValue, { color }]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summary: { flexGrow: 1, flexBasis: '22%', gap: 3, borderRadius: 10, backgroundColor: COLORS.canvas, padding: 10 },
  summaryValue: { fontSize: 20, fontWeight: '900' },
  summaryLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  exportButtons: { flexDirection: 'row', gap: 8 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowMain: { flex: 1, gap: 2 },
  driverName: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
  status: { color: COLORS.green, fontSize: 12, fontWeight: '900', textTransform: 'capitalize' },
  absent: { color: COLORS.red },
  late: { color: COLORS.red },
  leaveRow: { gap: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line, paddingVertical: 10 },
  leaveActions: { flexDirection: 'row', gap: 8 },
});
