import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, ChoiceField, DateTimeField, Field, Heading, Loading, Notice, Pagination, Screen, SmallText } from '../components/ui';
import { VehicleCard } from '../components/VehicleCard';
import { FleetIcon } from '../components/VehicleVisuals';
import { COLORS, DOCUMENT_TYPES, FUEL_TYPES, VEHICLE_STATUSES, VEHICLE_TYPES } from '../lib/constants';
import api, { API_URL, getAccessToken, getErrorMessage } from '../lib/api';
import type { Assignment, PageResult, Vehicle, VehicleDocument } from '../lib/types';
import { isManager } from '../lib/types';
import { assignmentForVehicle, type AssignmentLookupState } from '../lib/vehiclePresentation';

type EditableDocument = VehicleDocument & {
  number: string;
  issueDate: string;
  expiryDate: string;
  proofUri?: string;
  proofName?: string;
};

type VehicleForm = {
  vehicleType: string;
  regNo: string;
  make: string;
  model: string;
  manufactureYear: string;
  color: string;
  fuelType: string;
  seatingCapacity: string;
  odometer: string;
  chassisNo: string;
  engineNo: string;
  fastagAvailable: boolean;
  fastagIssuingBank: string;
  fastagId: string;
  fastagStatus: string;
  gpsDeviceId: string;
  status: string;
  notes: string;
  documents: EditableDocument[];
};

const emptyForm = (): VehicleForm => ({
  vehicleType: 'bus',
  regNo: '',
  make: '',
  model: '',
  manufactureYear: '',
  color: '',
  fuelType: 'diesel',
  seatingCapacity: '',
  odometer: '',
  chassisNo: '',
  engineNo: '',
  fastagAvailable: false,
  fastagIssuingBank: '',
  fastagId: '',
  fastagStatus: '',
  gpsDeviceId: '',
  status: 'active',
  notes: '',
  documents: [],
});

export default function FleetScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { editId: editIdParam } = useLocalSearchParams<{ editId?: string | string[] }>();
  const requestedEditId = Array.isArray(editIdParam) ? editIdParam[0] : editIdParam;
  const { width } = useWindowDimensions();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assignmentLookup, setAssignmentLookup] = useState<AssignmentLookupState>('loading');
  const [assignmentError, setAssignmentError] = useState('');
  const [form, setForm] = useState<VehicleForm>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState({ vehicleType: '', status: '', page: 1 });
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const canManage = isManager(user?.role);

  const loadAssignments = useCallback(async () => {
    try {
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
      setAssignments([...data.data, ...remainingPages.flatMap((page) => page.data.data)]);
      setAssignmentError('');
      setAssignmentLookup('ready');
    } catch (loadError) {
      setAssignmentLookup('error');
      setAssignmentError(getErrorMessage(loadError));
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get<PageResult<Vehicle>>('/vehicles', {
        params: {
          page: filters.page,
          limit: 10,
          search: searchQuery || undefined,
          vehicleType: filters.vehicleType || undefined,
          status: filters.status || undefined,
          sortBy: 'regNo',
          order: 'asc',
        },
      });
      setError('');
      if (data.data.length === 0 && filters.page > (data.pagination?.pages || 1)) {
        setFilters((current) => ({ ...current, page: data.pagination?.pages || 1 }));
      } else {
        setVehicles(data.data);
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

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (canManage) void loadAssignments();
  }, [canManage, loadAssignments]);

  const refresh = useCallback(async () => {
    setLoading(true);
    await Promise.all([load(), loadAssignments()]);
  }, [load, loadAssignments]);

  const update = (key: keyof VehicleForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const setFilter = (key: keyof typeof filters, value: string | number) => {
    setFilters((current) => ({ ...current, [key]: value, ...(key === 'page' ? {} : { page: 1 }) }));
  };
  const hasFilters = Boolean(search || filters.vehicleType || filters.status);

  const updateDocument = (index: number, patch: Partial<EditableDocument>) => {
    setForm((current) => ({
      ...current,
      documents: current.documents.map((document, documentIndex) =>
        documentIndex === index ? { ...document, ...patch } : document
      ),
    }));
  };

  const addDocument = () => {
    const nextType = DOCUMENT_TYPES.find(([type]) => !form.documents.some((document) => document.type === type))?.[0]
      || 'insurance';
    setForm((current) => ({
      ...current,
      documents: [...current.documents, { type: nextType, number: '', issueDate: '', expiryDate: '' }],
    }));
  };

  const pickProof = async (index: number) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Allow photo-library access to attach a document proof image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      setError('Each proof image must be 5 MB or smaller.');
      return;
    }
    setError('');
    updateDocument(index, {
      proofUri: asset.uri,
      proofName: asset.fileName || `document-proof-${index + 1}`,
      proofImage: undefined,
    });
  };

  const startEdit = useCallback((vehicle: Vehicle) => {
    setEditing(vehicle._id);
    setForm({
      vehicleType: vehicle.vehicleType || 'bus',
      regNo: vehicle.regNo || '',
      make: vehicle.make || '',
      model: vehicle.model || '',
      manufactureYear: vehicle.manufactureYear ? String(vehicle.manufactureYear) : '',
      color: vehicle.color || '',
      fuelType: vehicle.fuelType || 'diesel',
      seatingCapacity: String(vehicle.seatingCapacity || ''),
      odometer: vehicle.odometer == null ? '' : String(vehicle.odometer),
      chassisNo: vehicle.chassisNo || '',
      engineNo: vehicle.engineNo || '',
      fastagAvailable: Boolean(vehicle.fastagAvailable),
      fastagIssuingBank: vehicle.fastagIssuingBank || '',
      fastagId: vehicle.fastagId || '',
      fastagStatus: vehicle.fastagStatus || '',
      gpsDeviceId: vehicle.gpsDeviceId || '',
      status: vehicle.status || 'active',
      notes: vehicle.notes || '',
      documents: (vehicle.documents || []).map((document) => ({
        ...document,
        number: document.number || '',
        issueDate: document.issueDate ? new Date(document.issueDate).toISOString().slice(0, 10) : '',
        expiryDate: document.expiryDate ? new Date(document.expiryDate).toISOString().slice(0, 10) : '',
      })),
    });
    setFormOpen(true);
    setNotice('');
  }, []);

  useEffect(() => {
    if (!canManage || !requestedEditId) return;
    let active = true;
    api.get<{ data: Vehicle }>(`/vehicles/${encodeURIComponent(requestedEditId)}`)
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

  const cancelEdit = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormOpen(false);
  };

  const save = async () => {
    const regNo = form.regNo.replace(/[\s-]/g, '').toUpperCase();
    const seats = Number(form.seatingCapacity);
    const year = form.manufactureYear === '' ? undefined : Number(form.manufactureYear);
    if (!/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(regNo)) {
      setError('Enter a valid registration number, such as TN38AB1234.');
      return;
    }
    if (!form.make.trim() || !form.model.trim() || !Number.isInteger(seats) || seats < 1 || seats > 100) {
      setError('Make, model, and a seating capacity from 1 to 100 are required.');
      return;
    }
    if (year !== undefined && (!Number.isInteger(year) || year < 1990 || year > new Date().getFullYear() + 1)) {
      setError(`Manufacture year must be between 1990 and ${new Date().getFullYear() + 1}.`);
      return;
    }
    if (form.odometer && (!Number.isFinite(Number(form.odometer)) || Number(form.odometer) < 0)) {
      setError('Odometer must be a non-negative number.');
      return;
    }
    if (form.fastagAvailable && (!form.fastagIssuingBank.trim() || !form.fastagId.trim() || !form.fastagStatus.trim())) {
      setError('FASTag bank, ID, and status are required when FASTag is available.');
      return;
    }
    if (form.documents.some((document) => !document.expiryDate || Number.isNaN(new Date(document.expiryDate).getTime()))) {
      setError('Every vehicle document needs a valid expiry date.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const proofFiles: { blob: Blob; name: string }[] = [];
      const documents = [];
      for (const document of form.documents) {
        const nextDocument: Record<string, string | boolean | number | undefined | null> = {
          _id: document._id,
          type: document.type,
          number: document.number.trim() || null,
          issueDate: document.issueDate || null,
          expiryDate: document.expiryDate,
          removeProof: !document.proofImage && !document.proofUri,
        };
        if (document.proofUri) {
          const response = await fetch(document.proofUri);
          if (!response.ok) throw new Error('Unable to read the selected proof image.');
          const blob = await response.blob();
          const mimeType = blob.type || 'image/jpeg';
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
            throw new Error('Proof images must be JPG, PNG, or WebP files.');
          }
          if (blob.size > 5 * 1024 * 1024) throw new Error('Each proof image must be 5 MB or smaller.');
          proofFiles.push({ blob, name: document.proofName || `document-${proofFiles.length + 1}.jpg` });
          nextDocument.proofUploadIndex = proofFiles.length - 1;
          nextDocument.removeProof = false;
        }
        documents.push(nextDocument);
      }
      const payload = {
        vehicleType: form.vehicleType,
        regNo,
        make: form.make.trim(),
        model: form.model.trim(),
        manufactureYear: year,
        color: form.color.trim() || null,
        fuelType: form.fuelType,
        seatingCapacity: seats,
        odometer: form.odometer === '' ? undefined : Number(form.odometer),
        chassisNo: form.chassisNo.trim() || null,
        engineNo: form.engineNo.trim() || null,
        fastagAvailable: form.fastagAvailable,
        fastagIssuingBank: form.fastagAvailable ? form.fastagIssuingBank.trim() : null,
        fastagId: form.fastagAvailable ? form.fastagId.trim() : null,
        fastagStatus: form.fastagAvailable ? form.fastagStatus.trim() : null,
        gpsDeviceId: form.gpsDeviceId.trim() || null,
        status: form.status,
        notes: form.notes.trim() || undefined,
        documents,
      };
      if (proofFiles.length) {
        const multipart = new FormData();
        multipart.append('payload', JSON.stringify(payload));
        proofFiles.forEach((file) => multipart.append('proofs', file.blob, file.name));
        if (editing) await api.put(`/vehicles/${editing}`, multipart);
        else await api.post('/vehicles', multipart);
      } else if (editing) {
        await api.put(`/vehicles/${editing}`, payload);
      } else {
        await api.post('/vehicles', payload);
      }
      cancelEdit();
      setNotice(editing ? 'Vehicle updated.' : 'Vehicle added.');
      await load();
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const remove = (vehicle: Vehicle) => {
    Alert.alert('Delete vehicle?', `Delete ${vehicle.regNo}? This cannot be undone.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void api.delete(`/vehicles/${vehicle._id}`)
            .then(() => {
              setNotice(`${vehicle.regNo} deleted.`);
              return load();
            })
            .catch((deleteError: unknown) => setError(getErrorMessage(deleteError)));
        },
      },
    ]);
  };

  if (!canManage) return <Screen><Notice>You do not have permission to manage fleet vehicles.</Notice></Screen>;

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Heading title="Fleet" subtitle={`${pagination.total} vehicles`} />
        </View>
        {!formOpen ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => { setForm(emptyForm()); setEditing(null); setFormOpen(true); }}
            android_ripple={{ color: 'rgba(32, 42, 50, 0.12)' }}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          >
            <FleetIcon name="add" color={COLORS.paper} size={19} />
            <Text style={styles.addButtonText}>Add vehicle</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Notice>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {assignmentError ? (
        <Notice>Vehicle assignment status could not be verified: {assignmentError}</Notice>
      ) : null}
      <Card>
        <View style={styles.filterHeading}>
          <Text style={styles.sectionTitle}>Search and filter</Text>
          <SmallText>Find by registration, make, or model</SmallText>
        </View>
        <Field label="Vehicle search" value={search} onChangeText={setSearch} placeholder="e.g. TN38AB1234 or Ashok Leyland" />
        <ChoiceField label="Vehicle type" value={filters.vehicleType} options={[['', 'All types'], ...VEHICLE_TYPES]} onChange={(value) => setFilter('vehicleType', value)} />
        <ChoiceField label="Vehicle condition" value={filters.status} options={[['', 'All statuses'], ...VEHICLE_STATUSES]} onChange={(value) => setFilter('status', value)} />
        {hasFilters ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSearch('');
              setFilters({ vehicleType: '', status: '', page: 1 });
            }}
            style={({ pressed }) => [styles.clearFilters, pressed && styles.pressed]}
          >
            <Text style={styles.clearFiltersText}>Clear filters</Text>
          </Pressable>
        ) : null}
      </Card>
      {formOpen ? (
        <Card>
          <Text style={{ color: COLORS.ink, fontSize: 18, fontWeight: '800' }}>{editing ? 'Edit vehicle' : 'New vehicle'}</Text>
          <Text style={styles.formSection}>VEHICLE DETAILS</Text>
          <ChoiceField label="Vehicle type" value={form.vehicleType} options={VEHICLE_TYPES} onChange={(v) => update('vehicleType', v)} required />
          <Field label="Registration number" value={form.regNo} onChangeText={(v) => update('regNo', v)} placeholder="TN 38 AB 1234" autoCapitalize="characters" required />
          <Field label="Make" value={form.make} onChangeText={(v) => update('make', v)} placeholder="e.g. Ashok Leyland" required />
          <Field label="Model" value={form.model} onChangeText={(v) => update('model', v)} placeholder="e.g. Viking" required />
          <Field label="Manufacture year" value={form.manufactureYear} onChangeText={(v) => update('manufactureYear', v)} keyboardType="numeric" />
          <Field label="Color" value={form.color} onChangeText={(v) => update('color', v)} placeholder="e.g. White" />
          <ChoiceField label="Fuel type" value={form.fuelType} options={FUEL_TYPES} onChange={(v) => update('fuelType', v)} />
          <Field label="Seating capacity" value={form.seatingCapacity} onChangeText={(v) => update('seatingCapacity', v)} keyboardType="numeric" required />
          <Field label="Odometer (km)" value={form.odometer} onChangeText={(v) => update('odometer', v)} keyboardType="numeric" />
          <Text style={styles.formSection}>IDENTIFICATION & EQUIPMENT</Text>
          <Field label="Chassis number" value={form.chassisNo} onChangeText={(v) => update('chassisNo', v)} autoCapitalize="characters" />
          <Field label="Engine number" value={form.engineNo} onChangeText={(v) => update('engineNo', v)} autoCapitalize="characters" />
          <ChoiceField label="FASTag available" value={form.fastagAvailable ? 'yes' : 'no'} options={[['no', 'No'], ['yes', 'Yes']]} onChange={(v) => setForm((current) => ({ ...current, fastagAvailable: v === 'yes' }))} />
          {form.fastagAvailable ? (
            <>
              <Field label="FASTag issuing bank" value={form.fastagIssuingBank} onChangeText={(v) => update('fastagIssuingBank', v)} required />
              <Field label="FASTag ID" value={form.fastagId} onChangeText={(v) => update('fastagId', v)} required />
              <Field label="FASTag status" value={form.fastagStatus} onChangeText={(v) => update('fastagStatus', v)} required />
            </>
          ) : null}
          <Field label="GPS device ID" value={form.gpsDeviceId} onChangeText={(v) => update('gpsDeviceId', v)} />
          <ChoiceField label="Status" value={form.status} options={VEHICLE_STATUSES} onChange={(v) => update('status', v)} />
          <Field label="Notes" value={form.notes} onChangeText={(v) => update('notes', v)} multiline />
          <Text style={styles.formSection}>DOCUMENTS & EXPIRY DATES</Text>
          <ActionButton title="Add document" secondary onPress={addDocument} />
          {form.documents.map((document, index) => {
            const proofSource = document.proofUri
              ? { uri: document.proofUri }
              : document.proofImage?.filename && editing
                ? {
                    uri: `${API_URL}/vehicles/${editing}/documents/${encodeURIComponent(document.proofImage.filename)}`,
                    headers: getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : undefined,
                  }
                : null;
            return (
              <Card key={document._id || `document-${index}`}>
                <ChoiceField label="Document type" value={document.type} options={DOCUMENT_TYPES} onChange={(v) => updateDocument(index, { type: v })} required />
                <Field label="Document number" value={document.number} onChangeText={(v) => updateDocument(index, { number: v })} />
                <DateTimeField label="Issue date" value={document.issueDate} onChangeText={(v) => updateDocument(index, { issueDate: v })} clearable placeholder="Select issue date" />
                <DateTimeField label="Expiry date" value={document.expiryDate} onChangeText={(v) => updateDocument(index, { expiryDate: v })} clearable placeholder="Select expiry date" required />
                {proofSource ? (
                  <Image source={proofSource} resizeMode="contain" style={{ width: '100%', height: 150, borderRadius: 8 }} />
                ) : <SmallText>No proof image attached.</SmallText>}
                <ActionButton title={document.proofUri || document.proofImage ? 'Replace proof image' : 'Attach proof image'} secondary onPress={() => void pickProof(index)} />
                {document.proofUri || document.proofImage ? (
                  <ActionButton title="Remove proof image" danger onPress={() => updateDocument(index, { proofUri: undefined, proofName: undefined, proofImage: undefined })} />
                ) : null}
                <ActionButton
                  title="Remove document"
                  danger
                  onPress={() => setForm((current) => ({ ...current, documents: current.documents.filter((_, i) => i !== index) }))}
                />
              </Card>
            );
          })}
          <ActionButton title={saving ? 'Saving...' : editing ? 'Save changes' : 'Create vehicle'} onPress={() => void save()} disabled={saving} />
          <ActionButton title="Cancel" secondary onPress={cancelEdit} disabled={saving} />
        </Card>
      ) : null}

      {loading && !vehicles.length ? <Loading label="Loading fleet..." /> : null}
      {vehicles.length ? (
        <>
          <View style={styles.listHeading}>
            <Text style={styles.sectionTitle}>Vehicles</Text>
            <SmallText>{pagination.total} total</SmallText>
          </View>
          <View style={[styles.vehicleGrid, width >= 900 && styles.vehicleGridWide]}>
            {vehicles.map((vehicle) => (
              <View key={vehicle._id} style={[styles.vehicleColumn, width >= 900 && styles.vehicleColumnWide]}>
                <VehicleCard
                  vehicle={vehicle}
                  assignment={assignmentForVehicle(assignments, vehicle._id)}
                  lookupState={assignmentLookup}
                  onOpen={() => router.push({ pathname: '/vehicles/[id]', params: { id: vehicle._id } })}
                  onEdit={() => startEdit(vehicle)}
                  onDelete={user?.role === 'admin' ? () => remove(vehicle) : undefined}
                />
              </View>
            ))}
          </View>
        </>
      ) : null}
      {!loading && !vehicles.length ? (
        <Card>
          <SmallText>{hasFilters ? 'No vehicles match these filters.' : 'No vehicles have been added yet.'}</SmallText>
        </Card>
      ) : null}
      <Pagination
        page={pagination.page}
        pages={pagination.pages}
        total={pagination.total}
        limit={10}
        onChange={(page) => setFilter('page', page)}
        disabled={loading}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  formSection: { color: COLORS.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, paddingTop: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { flex: 1, minWidth: 0 },
  addButton: {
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
  addButtonText: { color: COLORS.paper, fontSize: 13, fontWeight: '800' },
  pressed: { opacity: 0.68 },
  filterHeading: { gap: 3, marginBottom: 2 },
  sectionTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  clearFilters: { alignSelf: 'flex-start', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 4 },
  clearFiltersText: { color: COLORS.blue, fontSize: 13, fontWeight: '800' },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vehicleGrid: { gap: 12 },
  vehicleGridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  vehicleColumn: { width: '100%' },
  vehicleColumnWide: { width: '48.5%' },
});
