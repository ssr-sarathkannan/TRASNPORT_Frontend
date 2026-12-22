import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, ChoiceField, DateTimeField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import { DriverCard } from '../components/DriverCard';
import { FleetIcon } from '../components/VehicleVisuals';
import api, { getErrorMessage } from '../lib/api';
import { COLORS, ROLE_OPTIONS } from '../lib/constants';
import type { Assignment, PageResult, TodayAttendance, User } from '../lib/types';
import { isManager } from '../lib/types';
import { driverAssignmentForDriver, type DriverLookupState } from '../lib/driverPresentation';

type UserForm = {
  name: string;
  email: string;
  phone: string;
  idNumber: string;
  password: string;
  role: string;
  canApproveTransport: boolean;
  licenseNumber: string;
  licenseClass: string;
  licenseExpiry: string;
  badgeNumber: string;
  bloodGroup: string;
  dateOfBirth: string;
  dateOfJoining: string;
  experienceYears: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

const emptyForm = (): UserForm => ({
  name: '',
  email: '',
  phone: '',
  idNumber: '',
  password: '',
  role: 'driver',
  canApproveTransport: false,
  licenseNumber: '',
  licenseClass: 'HPMV',
  licenseExpiry: '',
  badgeNumber: '',
  bloodGroup: '',
  dateOfBirth: '',
  dateOfJoining: '',
  experienceYears: '',
  address: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
});
const licenseClasses = [['LMV', 'LMV'], ['HMV', 'HMV'], ['HPMV', 'HPMV']] as const;
const bloodGroups = [['', 'Not recorded'], ...['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((value) => [value, value] as const)] as const;
const PAGE_SIZE = 10;

function generatePassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = Crypto.getRandomBytes(14);
  const chars = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]);
  if (!chars.some((char) => /[A-Za-z]/.test(char))) chars[0] = 'A';
  if (!chars.some((char) => /\d/.test(char))) chars[1] = '7';
  return chars.join('');
}

export default function PeopleScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { editId: editIdParam } = useLocalSearchParams<{ editId?: string | string[] }>();
  const requestedEditId = Array.isArray(editIdParam) ? editIdParam[0] : editIdParam;
  const { width } = useWindowDimensions();
  const [users, setUsers] = useState<User[]>([]);
  const [availableDriverIds, setAvailableDriverIds] = useState<Set<string>>(new Set());
  const [driverAssignments, setDriverAssignments] = useState<Assignment[]>([]);
  const [availabilityState, setAvailabilityState] = useState<DriverLookupState>('loading');
  const [assignmentState, setAssignmentState] = useState<DriverLookupState>('loading');
  const [driverDataError, setDriverDataError] = useState('');
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resetPassword, setResetPassword] = useState<Record<string, string>>({});
  const [credentials, setCredentials] = useState<{ name: string; email?: string; phone?: string; password: string } | null>(null);
  const [filters, setFilters] = useState({ role: '', status: '', page: 1 });
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attendance, setAttendance] = useState<TodayAttendance | null>(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const attendanceFocused = useRef(false);
  const canManage = isManager(user?.role);
  const canReview = user?.role === 'admin' || user?.canApproveTransport === true;

  const loadDriverData = useCallback(async () => {
    setAvailabilityState('loading');
    setAssignmentState('loading');
    setDriverDataError('');
    const [availableResult, assignmentResult] = await Promise.allSettled([
      api.get<{ data: { drivers: User[] } }>('/vehicle-assignments/availability'),
      (async () => {
        const { data } = await api.get<PageResult<Assignment>>('/vehicle-assignments', {
          params: { page: 1, limit: 100, status: 'assigned' },
        });
        const pages = data.pagination?.pages || 1;
        const remainingPages = await Promise.all(
          Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
            api.get<PageResult<Assignment>>('/vehicle-assignments', {
              params: { page: index + 2, limit: 100, status: 'assigned' },
            })
          )
        );
        return [...data.data, ...remainingPages.flatMap((page) => page.data.data)];
      })(),
    ]);

    const errors: string[] = [];
    if (availableResult.status === 'fulfilled') {
      setAvailableDriverIds(new Set(availableResult.value.data.data.drivers.map((driver) => driver._id)));
      setAvailabilityState('ready');
    } else {
      setAvailabilityState('error');
      errors.push(`Availability: ${getErrorMessage(availableResult.reason)}`);
    }

    if (assignmentResult.status === 'fulfilled') {
      setDriverAssignments(assignmentResult.value);
      setAssignmentState('ready');
    } else {
      setAssignmentState('error');
      errors.push(`Assignments: ${getErrorMessage(assignmentResult.reason)}`);
    }
    setDriverDataError(errors.join(' '));
  }, []);

  const loadAttendance = useCallback(async () => {
    if (!attendanceFocused.current || !canManage) return;
    setAttendanceLoading(true);
    try {
      const { data } = await api.get<{ data: TodayAttendance }>('/attendance/today');
      if (attendanceFocused.current) {
        setAttendance(data.data);
        setAttendanceError('');
      }
    } catch (loadError: unknown) {
      if (attendanceFocused.current) setAttendanceError(getErrorMessage(loadError));
    } finally {
      if (attendanceFocused.current) setAttendanceLoading(false);
    }
  }, [canManage]);

  useFocusEffect(useCallback(() => {
    attendanceFocused.current = true;
    void loadAttendance();
    const interval = setInterval(() => void loadAttendance(), 30_000);
    return () => {
      attendanceFocused.current = false;
      clearInterval(interval);
    };
  }, [loadAttendance]));

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<PageResult<User>>('/users', {
        params: {
          page: filters.page,
          limit: PAGE_SIZE,
          search: searchQuery || undefined,
          role: user?.role === 'admin' ? filters.role || undefined : 'driver',
          status: filters.status || undefined,
          sortBy: 'name',
          order: 'asc',
        },
      });
      if (data.data.length === 0 && filters.page > (data.pagination?.pages || 1)) {
        setFilters((current) => ({ ...current, page: data.pagination?.pages || 1 }));
      } else {
        setUsers(data.data);
        setPagination(data.pagination || { page: 1, pages: 1, total: data.data.length });
      }
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [filters, searchQuery, user]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (canManage) void loadDriverData();
  }, [canManage, loadDriverData]);

  const refresh = useCallback(async () => {
    await Promise.all([load(), ...(canManage ? [loadDriverData(), loadAttendance()] : [])]);
  }, [canManage, load, loadAttendance, loadDriverData]);

  const update = (key: keyof UserForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value } as UserForm));

  const setFilter = (key: keyof typeof filters, value: string | number) => {
    setFilters((current) => ({ ...current, [key]: value, ...(key === 'page' ? {} : { page: 1 }) }));
  };
  const hasFilters = Boolean(search || filters.role || filters.status);

  const startEdit = useCallback((target: User) => {
    const profile = target.driverProfile || {};
    setEditingUser(target);
    setForm({
      ...emptyForm(),
      name: target.name || '',
      email: target.email || '',
      phone: target.phone || '',
      idNumber: target.idNumber || '',
      role: target.role,
      canApproveTransport: target.canApproveTransport === true,
      licenseNumber: profile.licenseNumber || '',
      licenseClass: profile.licenseClass || 'HPMV',
      licenseExpiry: profile.licenseExpiry ? new Date(profile.licenseExpiry).toISOString().slice(0, 10) : '',
      badgeNumber: profile.badgeNumber || '',
      bloodGroup: profile.bloodGroup || '',
      dateOfBirth: profile.dateOfBirth ? new Date(profile.dateOfBirth).toISOString().slice(0, 10) : '',
      dateOfJoining: profile.dateOfJoining ? new Date(profile.dateOfJoining).toISOString().slice(0, 10) : '',
      experienceYears: profile.experienceYears == null ? '' : String(profile.experienceYears),
      address: profile.address || '',
      emergencyContactName: profile.emergencyContactName || '',
      emergencyContactPhone: profile.emergencyContactPhone || '',
    });
    setFormOpen(true);
    setNotice('');
  }, []);

  useEffect(() => {
    if (!canManage || !requestedEditId) return;
    let active = true;
    api.get<{ data: User }>(`/users/${encodeURIComponent(requestedEditId)}`)
      .then(({ data }) => {
        if (active) {
          setError('');
          startEdit(data.data);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [canManage, requestedEditId, startEdit]);

  const closeForm = () => {
    setFormOpen(false);
    setEditingUser(null);
    setForm(emptyForm());
  };

  const save = async () => {
    const role = user?.role === 'admin' ? form.role : 'driver';
    const phone = form.phone.trim();
    if (!form.name.trim() || !phone || !/^\+?[\d\s-]{7,15}$/.test(phone)) {
      setError('Enter a full name and a valid phone number.');
      return;
    }
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!editingUser && (!form.password || form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))) {
      setError('Password must contain at least 8 characters, one letter, and one number.');
      return;
    }
    if (role === 'driver' && (!form.licenseNumber.trim() || !form.licenseExpiry.trim())) {
      setError('Driver licence number and expiry date are required.');
      return;
    }
    if (role === 'driver' && Number.isNaN(new Date(form.licenseExpiry).getTime())) {
      setError('Enter a valid driver licence expiry date.');
      return;
    }
    if (role === 'driver' && form.experienceYears !== '' &&
      (!Number.isFinite(Number(form.experienceYears)) || Number(form.experienceYears) < 0 || Number(form.experienceYears) > 60)) {
      setError('Driver experience must be between 0 and 60 years.');
      return;
    }
    if (form.emergencyContactPhone && !/^\+?[\d\s-]{7,15}$/.test(form.emergencyContactPhone.trim())) {
      setError('Enter a valid emergency contact phone number.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        phone,
        idNumber: form.idNumber.trim() || undefined,
        role,
        ...(user?.role === 'admin' && editingUser?._id !== user?._id ? { canApproveTransport: form.canApproveTransport } : {}),
        ...(role === 'driver' ? {
          driverProfile: {
            licenseNumber: form.licenseNumber.trim(),
            licenseClass: form.licenseClass,
            licenseExpiry: new Date(form.licenseExpiry).toISOString(),
            badgeNumber: form.badgeNumber.trim() || null,
            bloodGroup: form.bloodGroup || null,
            dateOfBirth: form.dateOfBirth || null,
            dateOfJoining: form.dateOfJoining || null,
            experienceYears: form.experienceYears === '' ? null : Number(form.experienceYears),
            address: form.address.trim() || null,
            emergencyContactName: form.emergencyContactName.trim() || null,
            emergencyContactPhone: form.emergencyContactPhone.trim() || null,
          },
        } : {}),
      };
      if (editingUser) {
        await api.put(`/users/${editingUser._id}`, payload);
        setNotice(`${form.name.trim()} updated.`);
      } else {
        const { data } = await api.post<{ data: User }>('/users', { ...payload, password: form.password });
        setCredentials({ name: form.name.trim(), email: form.email.trim() || undefined, phone, password: form.password });
        setNotice(data.data.driverApprovalStatus === 'pending'
          ? 'Driver submitted for Transport Administration approval. The account cannot sign in until approved.'
          : 'Account created. The user must change the temporary password at first sign-in.');
      }
      closeForm();
      await refresh();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = (target: User) => {
    Alert.alert(`${target.isActive === false ? 'Activate' : 'Deactivate'} account?`, target.name, [
      { text: 'Keep', style: 'cancel' },
      {
        text: target.isActive === false ? 'Activate' : 'Deactivate',
        style: target.isActive === false ? 'default' : 'destructive',
        onPress: () => {
          void api.patch(`/users/${target._id}/status`, { isActive: target.isActive === false })
            .then(() => {
              setNotice(target.isActive === false ? 'Account activated.' : 'Account deactivated.');
              return refresh();
            })
            .catch((changeError: unknown) => setError(getErrorMessage(changeError)));
        },
      },
    ]);
  };

  const reset = async (target: User) => {
    const password = resetPassword[target._id] || '';
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Temporary password must contain at least 8 characters, one letter, and one number.');
      return;
    }
    setError('');
    try {
      await api.post(`/users/${target._id}/reset-password`, { password });
      setResetPassword((current) => ({ ...current, [target._id]: '' }));
      setCredentials({ name: target.name, email: target.email, phone: target.phone, password });
      setNotice('Password reset. The user must change it at next sign-in.');
    } catch (resetError) {
      setError(getErrorMessage(resetError));
    }
  };

  const remove = (target: User) => {
    Alert.alert('Delete account?', `Delete ${target.name}? This cannot be undone.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void api.delete(`/users/${target._id}`)
            .then(() => {
              setNotice('Account deleted.');
              return refresh();
            })
            .catch((deleteError: unknown) => setError(getErrorMessage(deleteError)));
        },
      },
    ]);
  };

  const reviewDriver = async (target: User, decision: 'approved' | 'rejected') => {
    try {
      const { data } = await api.patch<{ data: User }>(`/users/${target._id}/approval`, { decision });
      setNotice(`${data.data.name}: driver change ${decision}.`);
      await load();
    } catch (reviewError: unknown) {
      setError(getErrorMessage(reviewError));
    }
  };

  if (!canManage && !canReview) return <Screen><Notice>You do not have permission to view driver approvals.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <View style={styles.pageHeader}>
        <View style={styles.pageHeading}>
          <Heading title={user?.role === 'admin' ? 'People' : 'Drivers'} subtitle="Manage driver profiles and accounts." />
        </View>
        {canManage && !formOpen ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setEditingUser(null);
              setForm({ ...emptyForm(), password: generatePassword() });
              setFormOpen(true);
            }}
            android_ripple={{ color: 'rgba(32, 42, 50, 0.12)' }}
            style={({ pressed }) => [styles.createButton, pressed && styles.pressed]}
          >
            <FleetIcon name="add" color={COLORS.paper} size={19} />
            <Text style={styles.createButtonText}>{user?.role === 'transport_officer' ? 'Add driver' : 'Add account'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {driverDataError ? <Notice>Driver availability data could not be fully verified. {driverDataError}</Notice> : null}
      {canManage ? <Card>
        <View style={styles.attendanceHeading}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.sectionTitle}>Today&apos;s driver attendance</Text>
            <SmallText>
              {attendance ? `${attendance.date} · ${attendance.timeZone}` : attendanceLoading ? 'Updating attendance...' : 'Attendance is not loaded'}
            </SmallText>
          </View>
          <ActionButton title="Refresh" secondary onPress={() => void loadAttendance()} disabled={attendanceLoading} />
        </View>
        {attendanceError ? <Notice>{attendanceError}</Notice> : null}
        {attendance ? (
          <>
            <View style={styles.attendanceCounts}>
              <View style={styles.attendanceCount}>
                <Text style={styles.attendanceCountValue}>{attendance.present}</Text>
                <Text style={styles.attendanceCountLabel}>Present</Text>
              </View>
              <View style={styles.attendanceCount}>
                <Text style={[styles.attendanceCountValue, styles.otherStatus]}>{attendance.late}</Text>
                <Text style={styles.attendanceCountLabel}>Late</Text>
              </View>
              <View style={styles.attendanceCount}>
                <Text style={[styles.attendanceCountValue, styles.absentText]}>{attendance.absent}</Text>
                <Text style={styles.attendanceCountLabel}>Absent</Text>
              </View>
              <View style={styles.attendanceCount}>
                <Text style={[styles.attendanceCountValue, styles.otherStatus]}>{attendance.onLeave}</Text>
                <Text style={styles.attendanceCountLabel}>On leave</Text>
              </View>
            </View>
            {attendance.drivers.map((row) => (
              <View key={row.driver._id} style={styles.attendanceRow}>
                <View style={styles.attendanceDriver}>
                  <Text style={styles.attendanceName}>{row.driver.name}</Text>
                  <SmallText>{row.driver.phone || row.driver.idNumber || 'No contact recorded'}</SmallText>
                  {row.status === 'present' ? (
                    <SmallText>
                      In {row.clockInAt ? new Date(row.clockInAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—'}
                      {row.clockOutAt ? ` · Out ${new Date(row.clockOutAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : ' · Still clocked in'}
                      {row.isLate ? ` · Late ${row.lateMinutes}m` : ''}
                      {row.overtimeMinutes ? ` · OT ${row.overtimeMinutes}m` : ''}
                    </SmallText>
                  ) : null}
                </View>
                <Text style={[
                  styles.attendanceStatus,
                  row.status === 'absent' && styles.absentText,
                  ['on_leave', 'off_day', 'not_due'].includes(row.status) && styles.otherStatus,
                ]}>
                  {row.status === 'on_leave' ? 'On leave' : row.status === 'off_day' ? 'Off day' : row.status === 'not_due' ? 'Not due' : row.status === 'present' ? (row.isLate ? 'Late' : 'Present') : 'Absent'}
                </Text>
                {row.status === 'on_leave' && row.leaveReason ? <SmallText>{row.leaveReason}</SmallText> : null}
              </View>
            ))}
            {!attendance.drivers.length ? <SmallText>No active drivers to report.</SmallText> : null}
          </>
        ) : null}
      </Card> : null}
      {credentials ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontWeight: '800' }}>Temporary credentials</Text>
          <SmallText>{credentials.name} · {credentials.email || credentials.phone || 'No sign-in contact recorded'}</SmallText>
          <SmallText>Password: {credentials.password}</SmallText>
          <SmallText>Share securely. The user must change this password at their next sign-in.</SmallText>
          <ActionButton title="Dismiss credentials" secondary onPress={() => setCredentials(null)} />
        </Card>
      ) : null}
      <Card>
        <View style={styles.searchHeading}>
          <Text style={styles.sectionTitle}>Search and filter</Text>
          <SmallText>Search names, contact details, IDs, or licence numbers.</SmallText>
        </View>
        <Field
          label="People search"
          value={search}
          onChangeText={setSearch}
          placeholder={user?.role === 'admin' ? 'Name, email, phone, ID, or licence' : 'Name, phone, email, or licence'}
        />
        {user?.role === 'admin' ? (
          <ChoiceField label="Role" value={filters.role} options={[['', 'All roles'], ...ROLE_OPTIONS]} onChange={(value) => setFilter('role', value)} />
        ) : null}
        <ChoiceField label="Status" value={filters.status} options={[['', 'All statuses'], ['active', 'Active'], ['inactive', 'Inactive']]} onChange={(value) => setFilter('status', value)} />
        {hasFilters ? <ActionButton title="Clear filters" secondary onPress={() => {
          setSearch('');
          setFilters({ role: '', status: '', page: 1 });
        }} /> : null}
      </Card>
      {canManage && formOpen ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontSize: 18, fontWeight: '800' }}>{editingUser ? `Edit ${editingUser.name}` : 'New account'}</Text>
          <Text style={styles.formSection}>ACCOUNT DETAILS</Text>
          {user?.role === 'admin' && editingUser?._id !== user?._id ? (
            <ChoiceField label="Role" value={form.role} options={ROLE_OPTIONS} onChange={(v) => update('role', v)} required />
          ) : null}
          <Field label="Full name" value={form.name} onChangeText={(v) => update('name', v)} placeholder="Enter the person's full name" required />
          <Field label="Email (optional)" value={form.email} onChangeText={(v) => update('email', v)} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Phone number" value={form.phone} onChangeText={(v) => update('phone', v)} keyboardType="phone-pad" placeholder="+91 9876543210" required />
          <Field label="Staff / student ID (optional)" value={form.idNumber} onChangeText={(v) => update('idNumber', v)} autoCapitalize="characters" />
          {user?.role === 'admin' && editingUser?._id !== user?._id ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: form.canApproveTransport }}
              onPress={() => update('canApproveTransport', !form.canApproveTransport)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}
            >
              <Text style={{ color: form.canApproveTransport ? COLORS.green : COLORS.muted, fontWeight: '900' }}>{form.canApproveTransport ? '☑' : '☐'}</Text>
              <Text style={{ color: COLORS.ink, fontWeight: '700' }}>Transport Administration approval access</Text>
            </Pressable>
          ) : null}
          {!editingUser ? (
            <>
              <Field label="Temporary password" value={form.password} onChangeText={(v) => update('password', v)} secureTextEntry required hint="At least 8 characters, including one letter and one number." />
              <ActionButton title="Generate secure password" secondary onPress={() => update('password', generatePassword())} />
            </>
          ) : null}
          {form.role === 'driver' ? (
            <>
              <Text style={styles.formSection}>DRIVER PROFILE</Text>
              <Field label="Licence number" value={form.licenseNumber} onChangeText={(v) => update('licenseNumber', v)} autoCapitalize="characters" required />
              <ChoiceField label="Licence class" value={form.licenseClass} options={licenseClasses} onChange={(v) => update('licenseClass', v)} />
              <DateTimeField label="Licence expiry" value={form.licenseExpiry} onChangeText={(v) => update('licenseExpiry', v)} required clearable placeholder="Select expiry date" />
              <Field label="Badge number (PSV)" value={form.badgeNumber} onChangeText={(v) => update('badgeNumber', v)} />
              <ChoiceField label="Blood group" value={form.bloodGroup} options={bloodGroups} onChange={(v) => update('bloodGroup', v)} />
              <DateTimeField label="Date of birth" value={form.dateOfBirth} onChangeText={(v) => update('dateOfBirth', v)} clearable placeholder="Select date of birth" />
              <DateTimeField label="Date of joining" value={form.dateOfJoining} onChangeText={(v) => update('dateOfJoining', v)} clearable placeholder="Select date of joining" />
              <Field label="Years of experience" value={form.experienceYears} onChangeText={(v) => update('experienceYears', v)} keyboardType="numeric" />
              <Field label="Address" value={form.address} onChangeText={(v) => update('address', v)} multiline />
              <Field label="Emergency contact name" value={form.emergencyContactName} onChangeText={(v) => update('emergencyContactName', v)} />
              <Field label="Emergency contact phone" value={form.emergencyContactPhone} onChangeText={(v) => update('emergencyContactPhone', v)} keyboardType="phone-pad" />
            </>
          ) : null}
          {!editingUser ? <SmallText>The user will be asked to change this temporary password after signing in.</SmallText> : null}
          <ActionButton title={saving ? 'Saving...' : editingUser ? 'Save changes' : 'Create account'} onPress={() => void save()} disabled={saving} />
          <ActionButton title="Cancel" secondary onPress={closeForm} disabled={saving} />
        </Card>
      ) : null}
      {loading && !users.length ? <Loading label="Loading accounts..." /> : null}
      <View style={styles.resultsHeading}>
        <Text style={styles.sectionTitle}>{filters.role === 'driver' || user?.role === 'transport_officer' ? 'Drivers' : 'People'}</Text>
        <SmallText>{pagination.total} {hasFilters ? 'matching' : 'total'}</SmallText>
      </View>
      <View style={[styles.userGrid, width >= 900 && styles.userGridWide]}>
        {users.map((target) => {
          const accountActions = canManage && target._id !== user?._id ? (
            <View style={styles.accountActions}>
              <ActionButton
                title={target.isActive === false ? 'Activate account' : 'Deactivate account'}
                secondary
                onPress={() => toggleStatus(target)}
              />
              <Field
                label="Temporary password reset"
                value={resetPassword[target._id] || ''}
                onChangeText={(value) => setResetPassword((current) => ({ ...current, [target._id]: value }))}
                secureTextEntry
                required
                hint="At least 8 characters, including one letter and one number."
              />
              <ActionButton title="Reset password" secondary onPress={() => void reset(target)} />
              {user?.role === 'admin' ? <ActionButton title="Delete account" danger onPress={() => remove(target)} /> : null}
            </View>
          ) : null;
          const cardStyle = [styles.userColumn, width >= 900 && styles.userColumnWide];

          if (target.role === 'driver') {
            return (
              <View key={target._id} style={cardStyle}>
                <DriverCard
                  driver={target}
                  assignment={driverAssignmentForDriver(driverAssignments, target._id)}
                  availableDriverIds={availableDriverIds}
                  availabilityState={availabilityState}
                  assignmentState={assignmentState}
                  onOpen={() => router.push({ pathname: '/drivers/[id]', params: { id: target._id } })}
                  onEdit={() => startEdit(target)}
                  canEdit={canManage}
                >
                  {canReview && target.driverApprovalStatus === 'pending' ? <>
                    <SmallText>{target.driverApprovalIsNew ? 'New driver account awaiting approval.' : 'Driver details changed and await approval.'}</SmallText>
                    {target.pendingDriverChanges && <SmallText>Proposed name: {String(target.pendingDriverChanges.name || target.name)} · Licence: {String((target.pendingDriverChanges.driverProfile as Record<string, unknown> | undefined)?.licenseNumber || target.driverProfile?.licenseNumber || '')}</SmallText>}
                    <ActionButton title="Approve driver" onPress={() => void reviewDriver(target, 'approved')} />
                    <ActionButton title="Reject driver change" danger onPress={() => void reviewDriver(target, 'rejected')} />
                  </> : null}
                  {accountActions}
                </DriverCard>
              </View>
            );
          }

          return (
            <View key={target._id} style={cardStyle}>
              <Card>
                <Text style={styles.accountName}>{target.name}</Text>
                <SmallText>{ROLE_OPTIONS.find(([value]) => value === target.role)?.[1] || target.role} · {target.isActive === false ? 'Inactive' : 'Active'}</SmallText>
                {target.canApproveTransport ? <SmallText>Transport Administration approver</SmallText> : null}
                <SmallText>{target.email || target.phone || 'No contact details'}</SmallText>
                {target.idNumber ? <SmallText>ID: {target.idNumber}</SmallText> : null}
                <ActionButton title="Edit account" secondary onPress={() => startEdit(target)} />
                {accountActions}
              </Card>
            </View>
          );
        })}
      </View>
      {!loading && users.length === 0 ? <Card><SmallText>No accounts found.</SmallText></Card> : null}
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

const styles = StyleSheet.create({
  formSection: { color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, paddingTop: 4 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pageHeading: { flex: 1, minWidth: 0 },
  createButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
    borderRadius: 11,
    paddingHorizontal: 12,
    backgroundColor: COLORS.ink,
  },
  createButtonText: { color: COLORS.paper, fontSize: 13, fontWeight: '800' },
  pressed: { opacity: 0.68 },
  searchHeading: { gap: 3, marginBottom: 2 },
  sectionTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  attendanceHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  attendanceCounts: { flexDirection: 'row', gap: 10 },
  attendanceCount: { flex: 1, gap: 2, borderRadius: 10, backgroundColor: COLORS.canvas, padding: 12 },
  attendanceCountValue: { color: COLORS.green, fontSize: 22, fontWeight: '900' },
  attendanceCountLabel: { color: COLORS.muted, fontSize: 12, fontWeight: '700' },
  attendanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line, paddingVertical: 10 },
  attendanceDriver: { flex: 1, gap: 2 },
  attendanceName: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
  attendanceStatus: { color: COLORS.green, fontSize: 12, fontWeight: '900' },
  absentText: { color: COLORS.red },
  otherStatus: { color: COLORS.blue },
  resultsHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  userGrid: { gap: 12 },
  userGridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  userColumn: { width: '100%' },
  userColumnWide: { width: '48.5%' },
  accountName: { color: COLORS.ink, fontSize: 17, fontWeight: '900' },
  accountActions: { gap: 10 },
});
