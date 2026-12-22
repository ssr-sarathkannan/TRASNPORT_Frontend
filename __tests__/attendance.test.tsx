import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosResponse } from 'axios';
import DriverAttendanceCard from '../components/DriverAttendanceCard';
import api from '../lib/api';

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('../lib/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.',
}));
jest.mock('../components/ui', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    ActionButton: ({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={disabled}>
        <Text>{title}</Text>
      </Pressable>
    ),
    Card: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Heading: ({ title, subtitle }: { title: string; subtitle?: string }) => <View><Text>{title}</Text><Text>{subtitle}</Text></View>,
    Notice: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
    SmallText: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
  };
});

const mockGet = jest.mocked(api.get);
const mockPost = jest.mocked(api.post);

function response<T>(data: T): AxiosResponse<T> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
  };
}

describe('DriverAttendanceCard', () => {
  it('lets a driver clock in and then clock out', async () => {
    mockGet.mockResolvedValue(response({
      data: { date: '2026-11-28', timeZone: 'Asia/Kolkata', status: 'absent', attendance: null },
    }) as never);
    mockPost
      .mockResolvedValueOnce(response({
        data: {
          date: '2026-11-28',
          timeZone: 'Asia/Kolkata',
          status: 'clocked_in',
          attendance: { _id: 'attendance-1', date: '2026-11-28', clockInAt: '2026-11-28T04:30:00.000Z' },
        },
      }) as never)
      .mockResolvedValueOnce(response({
        data: {
          date: '2026-11-28',
          timeZone: 'Asia/Kolkata',
          status: 'clocked_out',
          attendance: {
            _id: 'attendance-1',
            date: '2026-11-28',
            clockInAt: '2026-11-28T04:30:00.000Z',
            clockOutAt: '2026-11-28T12:30:00.000Z',
          },
        },
      }) as never);

    const view = await render(<DriverAttendanceCard />);
    const clockInButton = await view.findByRole('button', { name: 'Clock in' });

    await act(async () => {
      fireEvent.press(clockInButton);
    });
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/attendance/clock-in'));
    const clockOutButton = await view.findByRole('button', { name: 'Clock out' });

    await act(async () => {
      fireEvent.press(clockOutButton);
    });
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/attendance/clock-out'));
    expect(await view.findByText('Shift completed')).toBeTruthy();
  });
});
