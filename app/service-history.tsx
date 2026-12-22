import { useCallback, useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, ChoiceField, DateTimeField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import api, { getErrorMessage } from '../lib/api';
import { COLORS, SERVICE_TYPES } from '../lib/constants';
import type { PageResult, Vehicle } from '../lib/types';
import { isManager } from '../lib/types';

type ServiceRecord = {
  _id: string;
  vehicle?: Vehicle | string;
  serviceType: string;
  status: string;
  serviceDate: string;
  odometer: number;
  provider?: string;
  workDescription: string;
  cost: number;
  nextServiceDate?: string;
  nextServiceOdometer?: number;
  notes?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
};

type RecordForm = {
  vehicle: string;
  serviceType: string;
  status: string;
  serviceDate: string;
  odometer: string;
  provider: string;
  workDescription: string;
  cost: string;
  nextServiceDate: string;
  nextServiceOdometer: string;
  notes: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyRecord = (): RecordForm => ({
  vehicle: '',
  serviceType: 'routine',
  status: 'completed',
  serviceDate: today(),
  odometer: '',
  provider: '',
  workDescription: '',
  cost: '0',
  nextServiceDate: '',
  nextServiceOdometer: '',
  notes: '',
});
const serviceStatuses = [
  ['completed', 'Completed'],
  ['scheduled', 'Scheduled'],
  ['in_progress', 'In progress'],
  ['cancelled', 'Cancelled'],
] as const;
const PAGE_SIZE = 10;
const isValidDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export default function ServiceHistoryScreen() {
  const { user } = useAuth();
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [form, setForm] = useState<RecordForm>(emptyRecord);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [stats, setStats] = useState<{ total?: number; totalSpend?: number; monthSpend?: number; dueSoon?: number; byStatus?: Record<string, number> } | null>(null);
  const [statsError, setStatsError] = useState('');
  const [vehiclesError, setVehiclesError] = useState('');
  const [filters, setFilters] = useState({ vehicle: '', serviceType: '', status: '', from: '', to: '', page: 1 });
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const manager = isManager(user?.role);
  const canReview = user?.role === 'admin' || user?.canApproveTransport === true;

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    if ((filters.from && !isValidDate(filters.from)) || (filters.to && !isValidDate(filters.to))) {
      setError('Use YYYY-MM-DD for service date filters.');
      setLoading(false);
      return;
    }
    if (filters.from && filters.to && filters.from > filters.to) {
      setError('The from date must be on or before the to date.');
      setLoading(false);
      return;
    }
    const [historyResult, vehicleResult, statsResult] = await Promise.allSettled([
      api.get<PageResult<ServiceRecord>>('/service-history', {
        params: {
          page: filters.page,
          limit: PAGE_SIZE,
          search: searchQuery || undefined,
          vehicle: filters.vehicle || undefined,
          serviceType: filters.serviceType || undefined,
          status: filters.status || undefined,
          from: filters.from || undefined,
          to: filters.to || undefined,
        },
      }),
      manager ? api.get<PageResult<Vehicle>>('/vehicles', { params: { page: 1, limit: 100, sortBy: 'regNo', order: 'asc' } }) : Promise.resolve({ data: { data: [] } }),
      manager || canReview ? api.get('/service-history/stats') : Promise.resolve({ data: { data: { total: 0 } } }),
    ]);
    if (historyResult.status === 'fulfilled') {
      const result = historyResult.value.data;
      if (result.data.length === 0 && filters.page > (result.pagination?.pages || 1)) {
        setFilters((current) => ({ ...current, page: result.pagination?.pages || 1 }));
      } else {
        setRecords(result.data);
        setPagination(result.pagination || { page: 1, pages: 1, total: result.data.length });
      }
    } else {
      setError(getErrorMessage(historyResult.reason));
    }
    if (vehicleResult.status === 'fulfilled') {
      setVehicles(vehicleResult.value.data.data);
      setVehiclesError('');
    } else {
      setVehiclesError(getErrorMessage(vehicleResult.reason));
    }
    if (statsResult.status === 'fulfilled') {
      setStats(statsResult.value.data.data);
      setStatsError('');
    } else {
      setStatsError(getErrorMessage(statsResult.reason));
    }
    setLoading(false);
  }, [canReview, filters, manager, searchQuery]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const update = (key: keyof RecordForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const startEdit = (record: ServiceRecord) => {
    const vehicleId = typeof record.vehicle === 'object' ? record.vehicle._id : record.vehicle || '';
    setEditingId(record._id);
    setForm({
      vehicle: vehicleId,
      serviceType: record.serviceType,
      status: record.status,
      serviceDate: record.serviceDate ? new Date(record.serviceDate).toISOString().slice(0, 10) : today(),
      odometer: String(record.odometer ?? ''),
      provider: record.provider || '',
      workDescription: record.workDescription || '',
      cost: String(record.cost ?? 0),
      nextServiceDate: record.nextServiceDate ? new Date(record.nextServiceDate).toISOString().slice(0, 10) : '',
      nextServiceOdometer: record.nextServiceOdometer == null ? '' : String(record.nextServiceOdometer),
      notes: record.notes || '',
    });
    setFormOpen(true);
  };

  const cancel = () => {
    setEditingId(null);
    setForm(emptyRecord());
    setFormOpen(false);
  };

  const setFilter = (key: keyof typeof filters, value: string | number) => {
    setFilters((current) => ({ ...current, [key]: value, ...(key === 'page' ? {} : { page: 1 }) }));
  };
  const hasFilters = Boolean(search || filters.vehicle || filters.serviceType || filters.status || filters.from || filters.to);

  const save = async () => {
    const odometer = Number(form.odometer);
    const cost = Number(form.cost);
    const nextOdometer = form.nextServiceOdometer === '' ? undefined : Number(form.nextServiceOdometer);
    if (!form.vehicle || !form.serviceDate || !form.workDescription.trim()) {
      setError('Vehicle, service date, and work description are required.');
      return;
    }
    if (!Number.isFinite(odometer) || odometer < 0 || !Number.isFinite(cost) || cost < 0) {
      setError('Enter valid non-negative odometer and cost values.');
      return;
    }
    if (nextOdometer !== undefined && (!Number.isFinite(nextOdometer) || nextOdometer < 0)) {
      setError('Next service odometer must be a non-negative number.');
      return;
    }
    if (form.nextServiceDate && form.nextServiceDate < form.serviceDate) {
      setError('Next service date must be on or after the service date.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        vehicle: form.vehicle,
        serviceType: form.serviceType,
        status: form.status,
        serviceDate: form.serviceDate,
        odometer,
        provider: form.provider.trim(),
        workDescription: form.workDescription.trim(),
        cost,
        nextServiceDate: form.nextServiceDate || null,
        nextServiceOdometer: nextOdometer ?? null,
        notes: form.notes.trim(),
      };
      if (editingId) await api.put(`/service-history/${editingId}`, payload);
      else await api.post('/service-history', payload);
      cancel();
      setNotice(editingId ? 'Service record updated.' : 'Service record saved.');
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const remove = (record: ServiceRecord) => {
    Alert.alert('Delete service record?', 'This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void api.delete(`/service-history/${record._id}`)
            .then(() => {
              setNotice('Service record deleted.');
              return load();
            })
            .catch((deleteError: unknown) => setError(getErrorMessage(deleteError)));
        },
      },
    ]);
  };

  const reviewRecord = async (record: ServiceRecord, decision: 'approved' | 'rejected') => {
    try {
      await api.patch(`/service-history/${record._id}/review`, { decision });
      setNotice(`Service record ${decision}.`);
      await load();
    } catch (reviewError: unknown) {
      setError(getErrorMessage(reviewError));
    }
  };

  if (!manager && !canReview) return <Screen><Notice>This page is for Transport Administration and fleet managers.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void load()}>
      <Heading title="Service history" subtitle="Record maintenance, repairs, and upcoming service needs." />
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {stats ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontWeight: '800' }}>Overview</Text>
          <SmallText>{stats.total ?? 0} records · {stats.byStatus?.completed ?? 0} completed</SmallText>
          <SmallText>Completed spend: ₹{Number(stats.totalSpend ?? 0).toLocaleString('en-IN')}</SmallText>
          <SmallText>This month: ₹{Number(stats.monthSpend ?? 0).toLocaleString('en-IN')} · Due soon: {stats.dueSoon ?? 0}</SmallText>
        </Card>
      ) : null}
      {statsError ? <Notice>Summary metrics are unavailable: {statsError}</Notice> : null}
      {vehiclesError ? <Notice>Vehicle options are unavailable: {vehiclesError}</Notice> : null}
      <Card>
        <Text style={{ color: COLORS.ink, fontWeight: '800' }}>Find service records</Text>
        <Field label="Search" value={search} onChangeText={setSearch} placeholder="Vehicle, provider, work, or notes" />
        <ChoiceField
          label="Vehicle"
          value={filters.vehicle}
          options={[['', 'All vehicles'], ...vehicles.map((vehicle) => [vehicle._id, `${vehicle.regNo} · ${vehicle.make}`] as const)]}
          onChange={(value) => setFilter('vehicle', value)}
        />
        <ChoiceField
          label="Service type"
          value={filters.serviceType}
          options={[['', 'All types'], ...SERVICE_TYPES]}
          onChange={(value) => setFilter('serviceType', value)}
        />
        <ChoiceField
          label="Status"
          value={filters.status}
          options={[['', 'All statuses'], ...serviceStatuses]}
          onChange={(value) => setFilter('status', value)}
        />
        <DateTimeField label="From date" value={filters.from} onChangeText={(value) => setFilter('from', value)} clearable placeholder="Select start date" />
        <DateTimeField label="To date" value={filters.to} onChangeText={(value) => setFilter('to', value)} clearable placeholder="Select end date" />
        {hasFilters ? (
          <ActionButton
            title="Clear filters"
            secondary
            onPress={() => {
              setSearch('');
              setFilters({ vehicle: '', serviceType: '', status: '', from: '', to: '', page: 1 });
            }}
          />
        ) : null}
      </Card>
      {manager && !formOpen ? <ActionButton title="Add service record" onPress={() => { setForm(emptyRecord()); setEditingId(null); setFormOpen(true); }} /> : null}
      {manager && formOpen ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontSize: 18, fontWeight: '800' }}>{editingId ? 'Edit service record' : 'New service record'}</Text>
          <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>VEHICLE & SERVICE</Text>
          <ChoiceField
            label="Vehicle"
            value={form.vehicle}
            options={vehicles.map((vehicle) => [vehicle._id, `${vehicle.regNo} · ${vehicle.make}`] as const)}
            onChange={(v) => update('vehicle', v)}
            required
          />
          <ChoiceField label="Service type" value={form.serviceType} options={SERVICE_TYPES} onChange={(v) => update('serviceType', v)} required />
          <ChoiceField label="Status" value={form.status} options={serviceStatuses} onChange={(v) => update('status', v)} />
          <DateTimeField label="Service date" value={form.serviceDate} onChangeText={(v) => update('serviceDate', v)} required clearable />
          <Field label="Odometer (km)" value={form.odometer} onChangeText={(v) => update('odometer', v)} keyboardType="numeric" required />
          <Field label="Service provider" value={form.provider} onChangeText={(v) => update('provider', v)} />
          <Field label="Cost (INR)" value={form.cost} onChangeText={(v) => update('cost', v)} keyboardType="decimal-pad" />
          <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>NEXT SERVICE</Text>
          <DateTimeField label="Next service date" value={form.nextServiceDate} onChangeText={(v) => update('nextServiceDate', v)} clearable />
          <Field label="Next service odometer (km)" value={form.nextServiceOdometer} onChangeText={(v) => update('nextServiceOdometer', v)} keyboardType="numeric" />
          <Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>WORK DETAILS</Text>
          <Field label="Work description" value={form.workDescription} onChangeText={(v) => update('workDescription', v)} multiline required placeholder="Describe the service or repair" />
          <Field label="Notes" value={form.notes} onChangeText={(v) => update('notes', v)} multiline />
          <ActionButton title={saving ? 'Saving...' : editingId ? 'Save changes' : 'Save record'} onPress={() => void save()} disabled={saving} />
          <ActionButton title="Cancel" secondary onPress={cancel} disabled={saving} />
        </Card>
      ) : null}
      {loading && !records.length ? <Loading label="Loading service history..." /> : null}
      {records.map((record) => {
        const vehicle = typeof record.vehicle === 'object' ? record.vehicle : null;
        return (
          <Card key={record._id}>
            <Text style={{ color: COLORS.ink, fontSize: 16, fontWeight: '800' }}>{vehicle?.regNo || 'Vehicle'} · {record.serviceType}</Text>
            <SmallText>{record.status} · {new Date(record.serviceDate).toLocaleDateString()} · {record.odometer} km</SmallText>
            <SmallText>{record.workDescription}</SmallText>
            <SmallText>Cost: ₹{Number(record.cost).toLocaleString('en-IN')}{record.provider ? ` · ${record.provider}` : ''}</SmallText>
            {record.approvalStatus === 'pending' ? <SmallText>Awaiting Transport Administration approval</SmallText> : null}
            {record.nextServiceDate ? <SmallText>Next service: {new Date(record.nextServiceDate).toLocaleDateString()}</SmallText> : null}
            {canReview && record.approvalStatus === 'pending' ? <>
              <ActionButton title="Approve service record" onPress={() => void reviewRecord(record, 'approved')} />
              <ActionButton title="Reject service record" danger onPress={() => void reviewRecord(record, 'rejected')} />
            </> : null}
            {manager ? <ActionButton title="Edit record" secondary onPress={() => startEdit(record)} /> : null}
            {user?.role === 'admin' ? <ActionButton title="Delete record" danger onPress={() => remove(record)} /> : null}
          </Card>
        );
      })}
      {!loading && records.length === 0 ? <Card><SmallText>No service records found.</SmallText></Card> : null}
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
