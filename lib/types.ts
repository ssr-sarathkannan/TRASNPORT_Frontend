export type Role = 'admin' | 'transport_officer' | 'driver' | 'transport_user' | string;

export type User = {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  idNumber?: string;
  role: Role;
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

export type AppNotification = {
  _id: string;
  title: string;
  body: string;
  category: 'vehicle_request' | 'assignment' | 'trip_sheet' | 'advance' | 'system' | 'compliance';
  data?: { route?: string; assignmentId?: string; advanceId?: string };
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
