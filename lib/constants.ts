export const COLORS = {
  ink: '#182534',
  muted: '#627184',
  paper: '#ffffff',
  canvas: '#f3f5f8',
  line: '#dfe5ec',
  accent: '#e9bd45',
  green: '#18794e',
  red: '#b42318',
  blue: '#2858a5',
};

export const VEHICLE_TYPES = [
  ['bus', 'Bus'],
  ['minibus', 'Mini bus'],
  ['van', 'Van'],
  ['car_hatchback', 'Car (Hatchback)'],
  ['car_suv', 'Car (SUV)'],
  ['car_sedan', 'Car (Sedan)'],
] as const;

export const FUEL_TYPES = [
  ['diesel', 'Diesel'],
  ['petrol', 'Petrol'],
  ['cng', 'CNG'],
  ['electric', 'Electric'],
  ['hybrid', 'Hybrid'],
] as const;

export const VEHICLE_STATUSES = [
  ['active', 'Active'],
  ['maintenance', 'In maintenance'],
  ['inactive', 'Inactive'],
] as const;

export const ROLE_OPTIONS = [
  ['admin', 'Administrator'],
  ['transport_officer', 'Transport officer'],
  ['driver', 'Driver'],
  ['transport_user', 'Transport user'],
] as const;

export const SERVICE_TYPES = [
  ['preventive', 'Preventive maintenance'],
  ['routine', 'Routine'],
  ['repair', 'Repair'],
  ['adblue', 'AdBlue refill'],
  ['oil_change', 'Oil change'],
  ['tyre_retread', 'Tyre retread'],
  ['fc', 'Painting (FC)'],
  ['inspection', 'Inspection'],
  ['wheel_alignment', 'Wheel alignment'],
  ['battery', 'Battery'],
  ['air_greese', 'Air & grease'],
  ['water_wash', 'Water wash'],
  ['Body_work', 'Body shop painting'],
  ['tyres', 'Tyres'],
  ['other', 'Other'],
] as const;

export const DOCUMENT_TYPES = [
  ['registration', 'Registration certificate'],
  ['insurance', 'Insurance'],
  ['fitness', 'Fitness certificate'],
  ['permit', 'Permit'],
  ['puc', 'Pollution certificate'],
  ['tax', 'Road tax'],
] as const;
