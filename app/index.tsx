import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { BarChart, ChartCard, DonutChart, StackedBars, type ChartValue } from '../components/charts';
import DriverAttendanceCard from '../components/DriverAttendanceCard';
import { ActionButton, Card, Heading, Loading, Notice, Screen, SmallText } from '../components/ui';
import api, { getErrorMessage } from '../lib/api';
import { COLORS, DOCUMENT_TYPES, FUEL_TYPES, ROLE_OPTIONS, VEHICLE_STATUSES, VEHICLE_TYPES } from '../lib/constants';
import type { AdvanceRequest, DashboardReport, PageResult } from '../lib/types';
import { isManager } from '../lib/types';

const roleTitle: Record<string, string> = Object.fromEntries(ROLE_OPTIONS);
const documentSeries = [
  { key: 'expired', label: 'Expired', color: '#c83b3b' },
  { key: 'due30', label: 'Due within 30 days', color: '#e2922b' },
  { key: 'due90', label: 'Due in 31–90 days', color: '#efcc62' },
  { key: 'valid', label: 'Valid beyond 90 days', color: '#25865b' },
];

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const [report, setReport] = useState<DashboardReport | null>(null);
  const [pendingAdvances, setPendingAdvances] = useState<number | null>(null);
  const [recentAdvances, setRecentAdvances] = useState<AdvanceRequest[]>([]);
  const [totalAdvances, setTotalAdvances] = useState<number | null>(null);
  const [advanceError, setAdvanceError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const manager = isManager(user?.role);

  const load = useCallback(async () => {
    if (!user || !manager) return;
    try {
      const { data } = await api.get<{ data: DashboardReport }>('/reports/dashboard');
      setError('');
      setReport(data.data);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [manager, user]);

  useEffect(() => {
    // The request only updates React state after its API promise settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const refreshDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    await load();
  }, [load]);

  useFocusEffect(useCallback(() => {
    if (!isManager(user?.role)) return undefined;
    let active = true;
    Promise.all([
      api.get<PageResult<AdvanceRequest>>('/advance-requests', { params: { page: 1, limit: 5 } }),
      api.get<PageResult<AdvanceRequest>>('/advance-requests', { params: { status: 'pending', page: 1, limit: 1 } }),
    ])
      .then(([recentResponse, pendingResponse]) => {
        if (recentResponse.status === 204 || pendingResponse.status === 204 ||
          !Array.isArray(recentResponse.data.data) || !Array.isArray(pendingResponse.data.data)) {
          throw new Error('The advances API did not return its JSON request list.');
        }
        if (active) {
          setAdvanceError('');
          setRecentAdvances(recentResponse.data.data);
          setTotalAdvances(recentResponse.data.pagination?.total ?? recentResponse.data.data.length);
          setPendingAdvances(pendingResponse.data.pagination?.total ?? pendingResponse.data.data.length);
        }
      })
      .catch((loadError: unknown) => {
        if (active) setAdvanceError(getErrorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [user?.role]));

  if (!user) return <Loading />;

  const links: [string, string, string][] = [];
  if (user.role === 'driver') links.push(['trips', 'My trips', 'View assignments and submit daily trip sheets']);
  if (user.role === 'driver' || manager) {
    links.push(['attendance', user.role === 'driver' ? 'Attendance & leave' : 'Attendance reports', 'Review attendance, lateness, and leave requests']);
  }
  if (user.role === 'driver' || manager) {
    links.push(['advances', 'Trip advances', 'Request trip funds and review generated receipts']);
  }
  if (user.role === 'transport_user') links.push(['requests', 'Vehicle requests', 'Request transport and track approvals']);
  if (manager) {
    links.push(
      ['fleet', 'Fleet', 'Manage vehicles, documents, and proof images'],
      ['assignments', 'Assignments', 'Schedule trips and review transport requests'],
      ['service-history', 'Service history', 'Review and record vehicle maintenance'],
      ['people', user.role === 'admin' ? 'People' : 'Drivers', 'Manage accounts and driver records']
    );
  }
  const attentionCount = report ? report.vehicles.docsDue + report.drivers.licenceDue : 0;

  return (
    <Screen refreshing={loading} onRefresh={() => void refreshDashboard()}>
      <View style={styles.hero}>
        <View style={styles.heroMeta}>
          <View style={styles.heroEyebrow}>
            <View style={styles.heroDot} />
            <Text style={styles.heroEyebrowText}>{manager ? 'OPERATIONS OVERVIEW' : 'TRANSPORT WORKSPACE'}</Text>
          </View>
          <Text style={styles.heroDate}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
          </Text>
        </View>
        <Text style={styles.heroTitle}>Welcome back, {user.name.split(' ')[0]}</Text>
        <Text style={styles.heroSubtitle}>
          {manager
            ? 'A clear view of your fleet, team, and upcoming compliance needs.'
            : `${roleTitle[user.role] || user.role} · Your transport services in one place.`}
        </Text>
        {manager ? (
          <View style={styles.compliancePanel}>
            <View style={styles.complianceCopy}>
              <Text style={styles.complianceLabel}>COMPLIANCE WATCH</Text>
              <Text style={styles.complianceDescription}>
                {report
                  ? attentionCount
                    ? `${attentionCount} item${attentionCount === 1 ? '' : 's'} due in the next 30 days`
                    : 'No documents or licences due in the next 30 days'
                  : 'Reviewing fleet and driver records'}
              </Text>
              {report ? (
                <Text style={styles.updatedAt}>
                  Updated {new Date(report.generatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </Text>
              ) : null}
            </View>
            <Text style={[styles.complianceCount, attentionCount > 0 && styles.complianceAlert]}>
              {report ? attentionCount.toLocaleString('en-IN') : '—'}
            </Text>
          </View>
        ) : null}
        {manager ? (
          <ActionButton title={loading ? 'Refreshing...' : 'Refresh dashboard'} secondary onPress={() => void refreshDashboard()} disabled={loading} />
        ) : null}
      </View>

      {error ? <Notice>{error}</Notice> : null}
      {manager && !report && !error ? <Loading label="Loading dashboard..." /> : null}
      {user.role === 'driver' ? <DriverAttendanceCard /> : null}
      <Heading title="Quick access" subtitle="Jump straight into your most-used tasks." />
      <View style={styles.quickGrid}>
        {links.map(([route, title, description]) => (
          <Pressable
            key={route}
            accessibilityRole="button"
            onPress={() => router.push(`/${route}` as never)}
            android_ripple={{ color: 'rgba(40, 88, 165, 0.1)' }}
            style={({ pressed }) => [styles.quickCard, pressed && styles.quickCardPressed]}
          >
            <Text style={styles.quickTitle}>{title}</Text>
            <Text style={styles.quickDescription}>{description}</Text>
            <View style={styles.quickFooter}>
              <Text style={styles.quickAction}>Open workspace</Text>
              <Text style={styles.quickChevron}>›</Text>
            </View>
          </Pressable>
        ))}
      </View>
      {manager ? (
        <Card>
          <Heading title="Trip advances" subtitle="Review driver advance requests and payment receipts." />
          <View style={styles.advanceSummary}>
            <View style={styles.advanceStat}>
              <Text style={styles.kpiLabel}>Pending requests</Text>
              <Text style={styles.kpiValue}>{pendingAdvances == null ? '—' : pendingAdvances.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.advanceStat}>
              <Text style={styles.kpiLabel}>All requests</Text>
              <Text style={styles.kpiValue}>{totalAdvances == null ? '—' : totalAdvances.toLocaleString('en-IN')}</Text>
            </View>
          </View>
          {advanceError ? <Notice>{advanceError}</Notice> : null}
          {recentAdvances.length ? recentAdvances.map((advance) => {
            const driverName = typeof advance.driver === 'string' ? 'Driver' : advance.driver?.name || 'Driver';
            const vehicleReg = typeof advance.vehicle === 'string' ? 'Vehicle' : advance.vehicle?.regNo || 'Vehicle';
            return (
              <Pressable key={advance._id} onPress={() => router.push('/advances')} style={styles.advanceRow}>
                <View style={styles.advanceCopy}>
                  <Text style={styles.advanceReference}>{advance.requestReceipt.reference}</Text>
                  <SmallText>{driverName} · {vehicleReg} · {advance.destination}</SmallText>
                </View>
                <View style={styles.advanceAmount}>
                  <Text style={styles.advanceReference}>₹{advance.requestedAmount.toLocaleString('en-IN')}</Text>
                  <SmallText>{advance.status}</SmallText>
                </View>
              </Pressable>
            );
          }) : (
            <SmallText>
              {advanceError ? 'Advance requests could not be loaded.' : totalAdvances == null ? 'Loading advance requests...' : 'No advance requests have been submitted yet.'}
            </SmallText>
          )}
          <ActionButton title="Open advances" secondary onPress={() => router.push('/advances')} />
        </Card>
      ) : null}
      {manager && report ? <ManagerDashboard report={report} isAdmin={user.role === 'admin'} /> : null}

      <Card>
        <Heading title="Your account" subtitle="Manage your personal details and access." />
        <ActionButton title="My profile" secondary onPress={() => router.push('/profile')} />
        <ActionButton
          title="Sign out"
          secondary
          onPress={() => {
            void logout().catch((logoutError) => setError(getErrorMessage(logoutError)));
          }}
        />
      </Card>
    </Screen>
  );
}

function ManagerDashboard({ report, isAdmin }: { report: DashboardReport; isAdmin: boolean }) {
  const charts = useMemo(() => {
    const count = (values: Record<string, number>, key: string) => values[key] || 0;
    const vehicles = report.vehicles;
    const drivers = report.drivers;
    const byType: ChartValue[] = VEHICLE_TYPES.map(([value, label]) => ({ label, value: count(vehicles.byType, value) }));
    const status: ChartValue[] = VEHICLE_STATUSES.map(([value, label]) => ({
      label,
      value: count(vehicles.byStatus, value),
      color: value === 'active' ? '#25865b' : value === 'maintenance' ? '#e2922b' : '#78838d',
    }));
    const fuel: ChartValue[] = FUEL_TYPES
      .map(([value, label]) => ({ label, value: count(vehicles.byFuel, value) }))
      .filter((item) => item.value > 0);
    const seats: ChartValue[] = VEHICLE_TYPES
      .map(([value, label]) => ({ label, value: count(vehicles.seatsByType, value) }))
      .filter((item) => item.value > 0);
    const documents = DOCUMENT_TYPES
      .map(([type, label]) => {
        const values = vehicles.docs[type];
        return { label: label.replace(' certificate', ''), values: values ? [values.expired, values.due30, values.due90, values.valid] : [0, 0, 0, 0] };
      })
      .filter((row) => row.values.some((value) => value > 0));
    const roles: ChartValue[] = Object.entries(isAdmin ? report.users?.byRole || {} : {}).map(([role, value]) => ({
      label: roleTitle[role] || role,
      value,
    }));
    return {
      byType,
      status,
      vehicleAssignment: [
        { label: 'Upcoming assignment', value: vehicles.assigned, color: '#25865b' },
        { label: 'No upcoming assignment', value: vehicles.unassigned, color: '#78838d' },
      ],
      seats,
      age: vehicles.ageBuckets.map((item) => ({ label: item.label, value: item.count })),
      fuel,
      documents,
      license: [
        { label: 'Expired', value: drivers.licence.expired, color: '#c83b3b' },
        { label: 'Due within 30 days', value: drivers.licence.due30, color: '#e2922b' },
        { label: 'Due in 31–90 days', value: drivers.licence.due90, color: '#efcc62' },
        { label: 'Valid beyond 90 days', value: drivers.licence.valid, color: '#25865b' },
        ...(drivers.licence.unknown ? [{ label: 'No expiry recorded', value: drivers.licence.unknown, color: '#78838d' }] : []),
      ],
      driverAssignment: [
        { label: 'Upcoming trip', value: drivers.assigned, color: COLORS.ink },
        { label: 'No upcoming trip', value: drivers.available, color: COLORS.accent },
      ],
      classes: Object.entries(drivers.byClass).map(([label, value]) => ({ label: label === 'unknown' ? 'Not recorded' : label, value })),
      experience: drivers.experience.map((item) => ({ label: item.label === 'unknown' ? 'Not recorded' : item.label, value: item.count })),
      roles,
    };
  }, [isAdmin, report]);

  const noVehicles = report.vehicles.total === 0;
  const noDrivers = report.drivers.active === 0;

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Kpi label="Vehicles" value={report.vehicles.total} hint={`${report.vehicles.active} active`} route="/fleet" />
        <Kpi label="Seat capacity" value={report.vehicles.activeSeats} hint="active vehicles" route="/fleet" />
        <Kpi label="Active drivers" value={report.drivers.active} hint={`${report.drivers.assigned} with upcoming trips`} route="/people" />
        <Kpi label="Vehicles unassigned" value={report.vehicles.unassigned} route="/assignments" />
        <Kpi label="Documents due" value={report.vehicles.docsDue} hint="next 30 days" route="/fleet" alert />
        <Kpi label="Licences due" value={report.drivers.licenceDue} hint="next 30 days" route="/people" alert />
      </View>

      <Heading title="Fleet" subtitle="Composition and use of the institution's vehicles." />
      <ChartCard title="Fleet by type" subtitle="All vehicles">
        {noVehicles ? <SmallText>Add vehicles to see the fleet mix.</SmallText> : <DonutChart data={charts.byType} centerLabel="vehicles" />}
      </ChartCard>
      <ChartCard title="Vehicle status" subtitle="Ready, in maintenance, or inactive">
        {noVehicles ? <SmallText>No vehicles recorded.</SmallText> : <DonutChart data={charts.status} centerLabel="vehicles" />}
      </ChartCard>
      <ChartCard title="Vehicle schedule coverage" subtitle="Upcoming assignments">
        {noVehicles ? <SmallText>No vehicles recorded.</SmallText> : <DonutChart data={charts.vehicleAssignment} centerLabel="vehicles" />}
      </ChartCard>
      <ChartCard title="Seats by vehicle type" subtitle="Active vehicles only"><BarChart data={charts.seats} /></ChartCard>
      <ChartCard title="Fleet age" subtitle="Vehicles by manufacture year"><BarChart data={charts.age} /></ChartCard>
      <ChartCard title="Fuel type" subtitle="Vehicles by fuel type"><BarChart data={charts.fuel} /></ChartCard>

      <Heading title="Compliance" subtitle="Documents and licences that are expired or approaching expiry." />
      <ChartCard title="Vehicle documents by expiry" subtitle="Expiry buckets for each document type">
        {charts.documents.length ? (
          <StackedBars rows={charts.documents} series={documentSeries} />
        ) : <SmallText>No vehicle documents recorded.</SmallText>}
      </ChartCard>
      <ChartCard title="Needs attention" subtitle="Soonest expiry first">
        {report.attention.length ? report.attention.map((item, index) => (
          <Pressable
            key={`${item.title}-${item.expiry}-${index}`}
            onPress={() => router.push(item.kind === 'driver' ? '/people' : '/fleet')}
            style={{ paddingVertical: 8, borderBottomWidth: index === report.attention.length - 1 ? 0 : 1, borderColor: COLORS.line }}
          >
            <Text style={{ color: COLORS.ink, fontWeight: '700' }}>{item.title} · {item.docType}</Text>
            <SmallText>{new Date(item.expiry).toLocaleDateString('en-IN')}</SmallText>
          </Pressable>
        )) : <SmallText>No records are due within 30 days.</SmallText>}
      </ChartCard>

      <Heading title="Drivers" subtitle="Availability, licence validity, and experience." />
      <ChartCard title="Licence status" subtitle="Active drivers">
        {noDrivers ? <SmallText>No active drivers recorded.</SmallText> : <DonutChart data={charts.license} centerLabel="drivers" />}
      </ChartCard>
      <ChartCard title="Driver schedule coverage" subtitle="Drivers with and without an upcoming trip">
        {noDrivers ? <SmallText>No active drivers recorded.</SmallText> : <DonutChart data={charts.driverAssignment} centerLabel="drivers" />}
      </ChartCard>
      <ChartCard title="Licence class" subtitle="Active drivers"><DonutChart data={charts.classes} centerLabel="drivers" /></ChartCard>
      <ChartCard title="Driver experience" subtitle="Years of experience"><BarChart data={charts.experience} /></ChartCard>
      {isAdmin && report.users ? (
        <ChartCard title="User accounts by role" subtitle={`${report.users.active} active of ${report.users.total} accounts`}>
          <BarChart data={charts.roles} />
        </ChartCard>
      ) : null}
    </>
  );
}

function Kpi({
  label,
  value,
  hint,
  route,
  alert,
}: {
  label: string;
  value: number;
  hint?: string;
  route: string;
  alert?: boolean;
}) {
  return (
    <Pressable onPress={() => router.push(route as never)} style={{ width: '48%', flexGrow: 1 }}>
      <Card>
        <View style={styles.kpiHeader}>
          <Text style={styles.kpiLabel}>{label}</Text>
          <View style={[styles.kpiMarker, alert && value > 0 && styles.kpiMarkerAlert]} />
        </View>
        <Text style={[styles.kpiValue, alert && value > 0 && styles.kpiValueAlert]}>{value.toLocaleString('en-IN')}</Text>
        {hint ? <Text style={styles.kpiHint}>{hint}</Text> : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    overflow: 'hidden',
    gap: 14,
    borderRadius: 22,
    backgroundColor: COLORS.ink,
    padding: 20,
  },
  heroMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  heroDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.accent },
  heroEyebrowText: { color: '#f5d67a', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  heroDate: { color: '#c4ccd5', fontSize: 12, fontWeight: '600' },
  heroTitle: { color: COLORS.paper, fontSize: 29, fontWeight: '900', letterSpacing: -0.5 },
  heroSubtitle: { color: '#d3dae2', fontSize: 14, lineHeight: 20, marginTop: -8 },
  compliancePanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    padding: 13,
  },
  complianceCopy: { flex: 1, gap: 3 },
  complianceLabel: { color: '#f5d67a', fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  complianceDescription: { color: COLORS.paper, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  updatedAt: { color: '#aeb8c4', fontSize: 11 },
  complianceCount: { color: COLORS.paper, fontSize: 30, fontWeight: '900' },
  complianceAlert: { color: '#f5d67a' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48%',
    minHeight: 145,
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 8,
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.paper,
    padding: 14,
    shadowColor: COLORS.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 8,
    elevation: 1,
  },
  quickCardPressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  quickTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  quickDescription: { flex: 1, color: COLORS.muted, fontSize: 12, lineHeight: 17 },
  quickFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quickAction: { color: COLORS.blue, fontSize: 11, fontWeight: '800' },
  quickChevron: { color: COLORS.blue, fontSize: 21, lineHeight: 22, fontWeight: '700' },
  kpiHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  kpiLabel: { flex: 1, color: COLORS.muted, fontSize: 12, fontWeight: '700', lineHeight: 17 },
  kpiMarker: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.accent, marginTop: 4 },
  kpiMarkerAlert: { backgroundColor: COLORS.red },
  kpiValue: { color: COLORS.ink, fontSize: 27, fontWeight: '900', letterSpacing: -0.4 },
  kpiValueAlert: { color: COLORS.red },
  kpiHint: { color: COLORS.muted, fontSize: 11, lineHeight: 16, marginTop: -6 },
  advanceSummary: { flexDirection: 'row', gap: 12 },
  advanceStat: { flex: 1, gap: 3, borderRadius: 10, backgroundColor: COLORS.canvas, padding: 12 },
  advanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line, paddingVertical: 10 },
  advanceCopy: { flex: 1, minWidth: 0, gap: 2 },
  advanceAmount: { alignItems: 'flex-end', gap: 2 },
  advanceReference: { color: COLORS.ink, fontSize: 13, fontWeight: '800' },
});
