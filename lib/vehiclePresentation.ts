import { DOCUMENT_TYPES, FUEL_TYPES, VEHICLE_TYPES } from './constants';
import type { Assignment, Vehicle, VehicleDocument } from './types';

export type AssignmentLookupState = 'loading' | 'ready' | 'error';
export type VehicleAvailability = 'available' | 'assigned' | 'maintenance' | 'inactive' | 'checking' | 'unknown';
export type DocumentStatus = 'expired' | 'dueSoon' | 'valid' | 'unknown';
export type DocumentSummaryStatus = 'expired' | 'dueSoon' | 'valid' | 'review' | 'none';

export function vehicleTypeLabel(value: string) {
  return VEHICLE_TYPES.find(([type]) => type === value)?.[1] || value;
}

export function fuelTypeLabel(value?: string) {
  if (!value) return 'Not recorded';
  return FUEL_TYPES.find(([type]) => type === value)?.[1] || value;
}

export function documentTypeLabel(value: string) {
  return DOCUMENT_TYPES.find(([type]) => type === value)?.[1] || value;
}

export function assignmentVehicleId(assignment: Assignment) {
  return typeof assignment.vehicle === 'string' ? assignment.vehicle : assignment.vehicle?._id;
}

export function assignedDriver(assignment?: Assignment) {
  return assignment && typeof assignment.driver !== 'string' ? assignment.driver : undefined;
}

export function assignmentForVehicle(assignments: Assignment[], vehicleId: string) {
  return assignments.find(
    (assignment) => assignment.status === 'assigned' && assignmentVehicleId(assignment) === vehicleId
  );
}

export function vehicleAvailability(
  vehicle: Vehicle,
  assignment: Assignment | undefined,
  lookupState: AssignmentLookupState
): VehicleAvailability {
  if (vehicle.status === 'maintenance') return 'maintenance';
  if (vehicle.status === 'inactive') return 'inactive';
  if (vehicle.status !== 'active') return 'unknown';
  if (assignment) return 'assigned';
  if (lookupState === 'loading') return 'checking';
  return lookupState === 'ready' ? 'available' : 'unknown';
}

export function documentStatus(expiryDate?: string, now = new Date()): DocumentStatus {
  if (!expiryDate) return 'unknown';
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return 'unknown';

  expiry.setUTCHours(23, 59, 59, 999);
  if (expiry < now) return 'expired';
  if (expiry.getTime() <= now.getTime() + 30 * 24 * 60 * 60 * 1000) return 'dueSoon';
  return 'valid';
}

export function documentSummary(documents: VehicleDocument[] = [], now = new Date()) {
  const counts = { expired: 0, dueSoon: 0, valid: 0, unknown: 0 };
  for (const document of documents) counts[documentStatus(document.expiryDate, now)] += 1;

  let status: DocumentSummaryStatus = 'none';
  if (documents.length) {
    if (counts.expired) status = 'expired';
    else if (counts.dueSoon) status = 'dueSoon';
    else if (counts.unknown) status = 'review';
    else status = 'valid';
  }

  return { ...counts, total: documents.length, status };
}
