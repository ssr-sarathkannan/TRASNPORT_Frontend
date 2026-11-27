import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosResponse } from 'axios';
import TripSheetsScreen from '../app/trip-sheets/[assignmentId]';
import api from '../lib/api';
import type { Assignment } from '../lib/types';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ assignmentId: 'assignment-123' }),
}));

jest.mock('../lib/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  getErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : 'Something went wrong.',
}));

type TripSheet = {
  _id: string;
  startOdometer: number;
  endOdometer: number;
  fuelConsumed?: number;
  notes?: string;
  submittedAt: string;
  vehicle?: { regNo: string };
  driver?: { name: string };
};

type TripSheetResponse = {
  assignment: Assignment;
  data: TripSheet[];
  pagination: { page: number; pages: number; total: number; limit: number };
};

const mockGet = jest.mocked(api.get);

const assignment: Assignment = {
  _id: 'assignment-123',
  type: 'availability',
  status: 'completed',
  purpose: 'Airport transfer',
  pickupLocation: 'Transport office',
  destination: 'Airport',
};

function makeResponse(data: TripSheetResponse): AxiosResponse<TripSheetResponse> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
  };
}

function responseWithTripSheets(data: TripSheet[]): TripSheetResponse {
  return {
    assignment,
    data,
    pagination: { page: 1, pages: 1, total: data.length, limit: 10 },
  };
}

describe('TripSheetsScreen', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it('renders the assignment and returned trip-sheet details', async () => {
    mockGet.mockResolvedValueOnce(makeResponse(responseWithTripSheets([{
      _id: 'sheet-1',
      startOdometer: 1200,
      endOdometer: 1345,
      fuelConsumed: 18,
      notes: 'Traffic near the airport.',
      submittedAt: '2025-01-15T10:00:00.000Z',
      vehicle: { regNo: 'TN 01 AB 1234' },
      driver: { name: 'Arun Kumar' },
    }])));

    await render(<TripSheetsScreen />);

    expect(await screen.findByText('Airport transfer')).toBeTruthy();
    expect(screen.getByText('TN 01 AB 1234 · Arun Kumar')).toBeTruthy();
    expect(screen.getByText('145 km')).toBeTruthy();
    expect(screen.getByText('Fuel consumed · 18 L')).toBeTruthy();
    expect(screen.getByText('Traffic near the airport.')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith(
      '/vehicle-assignments/assignment-123/trip-sheets',
      expect.objectContaining({ params: { page: 1, limit: 10 } }),
    );
  });

  it('shows a loading state while the request is pending', async () => {
    let resolveRequest!: (response: AxiosResponse<TripSheetResponse>) => void;
    const pendingRequest = new Promise<AxiosResponse<TripSheetResponse>>((resolve) => {
      resolveRequest = resolve;
    });
    mockGet.mockReturnValueOnce(pendingRequest);

    await render(<TripSheetsScreen />);

    expect(screen.getByText('Loading trip sheets...')).toBeTruthy();

    await act(async () => {
      resolveRequest(makeResponse(responseWithTripSheets([])));
      await pendingRequest;
    });

    expect(await screen.findByText('No trip sheets submitted for this assignment.')).toBeTruthy();
  });

  it('shows an API error and lets the user retry successfully', async () => {
    mockGet
      .mockRejectedValueOnce(new Error('Unable to load trip sheets.'))
      .mockResolvedValueOnce(makeResponse(responseWithTripSheets([])));

    await render(<TripSheetsScreen />);

    expect(await screen.findByText('Unable to load trip sheets.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('No trip sheets submitted for this assignment.')).toBeTruthy();
  });

  it('shows an empty state when the API returns no trip sheets', async () => {
    mockGet.mockResolvedValueOnce(makeResponse(responseWithTripSheets([])));

    await render(<TripSheetsScreen />);

    expect(await screen.findByText('No trip sheets submitted for this assignment.')).toBeTruthy();
  });
});
