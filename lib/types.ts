export type Role = 'admin' | 'transport_officer' | 'driver' | 'transport_user' | string;

export type User = {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  idNumber?: string;
  role: Role;
  canApproveTransport?: boolean;
  driverApprovalStatus?: 'pending' | 'approved' | 'rejected';
  driverApprovalIsNew?: boolean;
  pendingDriverChanges?: Record<string, unknown>;
  mustChangePassword?: boolean;
  isActive?: boolean;
  driverProfile?: {
    licenseNumber?: string;
    licenseClass?: string;
    licenseExpiry?: string;
    badgeNumber?: string;
    bloodGroup?: string;
    dateOfBirth?: string;
    dateOfJoining?: string;
    experienceYears?: number;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
  };
};

export type Vehicle = {
  _id: string;
  regNo: string;
  make: string;
  model: string;
  vehicleType: string;
  seatingCapacity: number;
  status: string;
  fuelType?: string;
  manufactureYear?: number;
  color?: string;
  odometer?: number;
  chassisNo?: string;
  engineNo?: string;
  fastagAvailable?: boolean;
  fastagIssuingBank?: string;
  fastagId?: string;
  fastagStatus?: string;
  gpsDeviceId?: string;
  notes?: string;
  documents?: VehicleDocument[];
};

export type VehicleDocument = {
  _id?: string;
  type: string;
  number?: string;
  issueDate?: string;
  expiryDate?: string;
  proofImage?: { filename: string; mimeType?: string };
};

export type Assignment = {
  _id: string;
  type: 'availability' | 'request';
  status: 'pending' | 'assigned' | 'rejected' | 'cancelled' | 'completed';
  vehicle?: Vehicle | string;
  driver?: User | string;
  requestedBy?: User | string;
  createdAt?: string;
  purpose?: string;
  startAt?: string;
  endAt?: string;
  pickupLocation?: string;
  destination?: string;
  passengerCount?: number;
  preferredVehicleType?: string;
  notes?: string;
  history?: Array<{
    fromStatus?: string;
    toStatus: string;
    reason?: string;
    changedAt?: string;
  }>;
};

export type PageResult<T> = {
  data: T[];
  pagination?: { page: number; pages: number; total: number; limit: number };
};

export type MyAttendance = {
  date: string;
  timeZone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  status: 'absent' | 'clocked_in' | 'clocked_out';
  attendance: {
    _id: string;
    date: string;
    clockInAt: string;
    clockOutAt?: string;
    isLate?: boolean;
    lateMinutes?: number;
    overtimeMinutes?: number;
  } | null;
};

export type TodayAttendance = {
  date: string;
  timeZone: string;
  shiftStart: string;
  shiftEnd: string;
  graceMinutes: number;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  offDay: number;
  notDue: number;
  drivers: {
    driver: Pick<User, '_id' | 'name'> & { phone?: string; idNumber?: string };
    status: 'present' | 'absent' | 'on_leave' | 'off_day' | 'not_due';
    clockInAt: string | null;
    clockOutAt: string | null;
    isLate: boolean;
    lateMinutes: number;
    overtimeMinutes: number;
    leaveReason?: string | null;
  }[];
};

export type AttendanceHistoryItem = TodayAttendance['drivers'][number] & { date: string };

export type LeaveRequest = {
  _id: string;
  driver: User | string;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: User | string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt?: string;
};

export type AppNotification = {
  _id: string;
  title: string;
  body: string;
  category: 'vehicle_request' | 'assignment' | 'trip_sheet' | 'advance' | 'system' | 'compliance' | 'attendance';
  data?: { route?: string; assignmentId?: string; advanceId?: string; leaveRequestId?: string; date?: string; driverId?: string };
  readAt?: string | null;
  createdAt?: string;
};

export type AdvanceRequest = {
  _id: string;
  assignment: Assignment | string;
  driver: User | string;
  vehicle: Vehicle | string;
  destination: string;
  distanceKm: number;
  requestedAmount: number;
  purpose?: string;
  proof?: { filename?: string; mimeType?: string };
  requestReceipt: { reference: string; issuedAt: string };
  status: 'pending' | 'approved' | 'rejected' | 'acknowledged';
  review?: {
    reviewedBy?: User | string;
    reviewedAt?: string;
    decision?: 'approved' | 'rejected';
    approvedAmount?: number;
    note?: string;
  };
  acknowledgement?: {
    acknowledgedBy?: User | string;
    acknowledgedAt?: string;
    paidAmount?: number;
    note?: string;
    receiptReference?: string;
  };
  createdAt?: string;
};

export type DashboardReport = {
  generatedAt: string;
  vehicles: {
    total: number;
    active: number;
    activeSeats: number;
    docsDue: number;
    assigned: number;
    unassigned: number;
    byType: Record<string, number>;
    seatsByType: Record<string, number>;
    byStatus: Record<string, number>;
    byFuel: Record<string, number>;
    ageBuckets: Array<{ label: string; count: number }>;
    docs: Record<string, { expired: number; due30: number; due90: number; valid: number; unknown: number }>;
  };
  drivers: {
    total: number;
    active: number;
    inactive: number;
    assigned: number;
    available: number;
    licence: { expired: number; due30: number; due90: number; valid: number; unknown: number };
    licenceDue: number;
    byClass: Record<string, number>;
    experience: Array<{ label: string; count: number }>;
  };
  users?: { total: number; active: number; byRole: Record<string, number> };
  attention: Array<{ kind: string; title: string; docType: string; expiry: string }>;
};

export const isManager = (role?: Role) => role === 'admin' || role === 'transport_officer';
