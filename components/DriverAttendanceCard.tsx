import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { ActionButton, Card, Heading, Notice, SmallText } from './ui';
import api, { getErrorMessage } from '../lib/api';
import { COLORS } from '../lib/constants';
import type { MyAttendance } from '../lib/types';

const REFRESH_INTERVAL_MS = 30_000;

function formatTime(value?: string) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not recorded'
    : date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export default function DriverAttendanceCard() {
  const [attendance, setAttendance] = useState<MyAttendance | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = async () => {
      try {
        const { data } = await api.get<{ data: MyAttendance }>('/attendance/me');
        if (active) {
          setAttendance(data.data);
          setError('');
        }
      } catch (loadError: unknown) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setLoading(false);
      }
    };

    void refresh();
    const interval = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []));

  const punch = async () => {
    if (!attendance) {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get<{ data: MyAttendance }>('/attendance/me');
        setAttendance(data.data);
      } catch (loadError: unknown) {
        setError(getErrorMessage(loadError));
      } finally {
        setLoading(false);
      }
      return;
    }
    if (attendance.status === 'clocked_out') return;
    setSaving(true);
    setError('');
    try {
      const path = attendance.status === 'absent' ? '/attendance/clock-in' : '/attendance/clock-out';
      const { data } = await api.post<{ data: MyAttendance }>(path);
      setAttendance(data.data);
    } catch (punchError: unknown) {
      setError(getErrorMessage(punchError));
    } finally {
      setSaving(false);
    }
  };

  const punchDisabled = loading || saving || attendance?.status === 'clocked_out';
  const punchLabel = loading
    ? 'Checking attendance...'
    : saving
      ? 'Recording punch...'
      : !attendance && error
        ? 'Try again'
      : attendance?.status === 'absent'
        ? 'Clock in'
        : attendance?.status === 'clocked_in'
          ? 'Clock out'
          : 'Clocked out for today';

  return (
    <Card>
      <Heading title="Daily attendance" subtitle="Record your arrival and departure for today." />
      {attendance ? (
        <View style={{ gap: 7 }}>
          <Text style={{ color: COLORS.ink, fontSize: 14, fontWeight: '800' }}>
            {attendance.status === 'absent' ? 'Not clocked in yet' : attendance.status === 'clocked_in' ? 'Currently clocked in' : 'Shift completed'}
          </Text>
          <SmallText>
            Attendance date: {attendance.date} · {attendance.timeZone}
          </SmallText>
          <SmallText>Shift {attendance.shiftStart}–{attendance.shiftEnd} · {attendance.graceMinutes} min grace</SmallText>
          {attendance.attendance ? (
            <>
              <SmallText>Clock-in: {formatTime(attendance.attendance.clockInAt)}</SmallText>
              {attendance.attendance.isLate ? <SmallText>Late by {attendance.attendance.lateMinutes || 0} minutes after shift start</SmallText> : null}
              {attendance.attendance.clockOutAt ? <SmallText>Clock-out: {formatTime(attendance.attendance.clockOutAt)}</SmallText> : null}
              {attendance.attendance.overtimeMinutes ? <SmallText>Overtime: {attendance.attendance.overtimeMinutes} minutes</SmallText> : null}
            </>
          ) : null}
        </View>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      {!attendance && !error ? <SmallText>Loading today&apos;s attendance...</SmallText> : null}
      <ActionButton title={punchLabel} onPress={() => void punch()} disabled={punchDisabled} />
    </Card>
  );
}
