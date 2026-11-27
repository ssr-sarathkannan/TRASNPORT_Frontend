import type { Assignment, User } from './types';

export type DriverLookupState = 'loading' | 'ready' | 'error';
export type DriverAvailability = 'available' | 'assigned' | 'unavailable' | 'inactive' | 'checking' | 'unknown';
export type LicenceStatus = 'expired' | 'dueSoon' | 'valid' | 'unknown';

export function driverAssignmentForDriver(assignments: Assignment[], driverId: string) {
  return assignments.find((assignment) => {
    if (assignment.status !== 'assigned') return false;
    const assignedDriverId = typeof assignment.driver === 'string' ? assignment.driver : assignment.driver?._id;
    return assignedDriverId === driverId;
  });
}

export function driverAvailability(
  driver: User,
  assignment: Assignment | undefined,
  availableDriverIds: Set<string>,
  availabilityState: DriverLookupState,
  assignmentState: DriverLookupState
): DriverAvailability {
  if (driver.isActive === false) return 'inactive';
  if (assignment) return 'assigned';
  if (availableDriverIds.has(driver._id)) return 'available';
  if (availabilityState === 'loading' || assignmentState === 'loading') return 'checking';
  if (availabilityState === 'error' || assignmentState === 'error') return 'unknown';
  return 'unavailable';
}

export function driverInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function driverLicenceStatus(expiryDate?: string, now = new Date()): LicenceStatus {
  if (!expiryDate) return 'unknown';
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) return 'unknown';

  expiry.setUTCHours(23, 59, 59, 999);
  if (expiry < now) return 'expired';
  if (expiry.getTime() <= now.getTime() + 30 * 24 * 60 * 60 * 1000) return 'dueSoon';
  return 'valid';
}
