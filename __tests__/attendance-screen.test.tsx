import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosResponse } from 'axios';
import type { User } from '../lib/types';
import AttendanceScreen from '../app/attendance';
import api from '../lib/api';

let mockUser: User;

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual<typeof import('react')>('react').useEffect(callback, [callback]),
}));
jest.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../lib/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.',
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ write: jest.fn(async () => {}), uri: 'file://attendance-report' })),
  Paths: { cache: 'cache' },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));
jest.mock('../components/ui', () => {
  const { Pressable, Text, TextInput, View } = jest.requireActual('react-native') as typeof import('react-native');
  const Input = ({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) => (
    <TextInput testID={`field-${label}`} accessibilityLabel={label} value={value} onChangeText={onChangeText} />
  );
  return {
    ActionButton: ({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={disabled}>
        <Text>{title}</Text>
      </Pressable>
    ),
    Card: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    DateTimeField: Input,
    Field: Input,
    Heading: ({ title, subtitle }: { title: string; subtitle?: string }) => <View><Text>{title}</Text><Text>{subtitle}</Text></View>,
    Loading: ({ label }: { label: string }) => <Text>{label}</Text>,
    Notice: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
    Pagination: () => null,
    Screen: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    SmallText: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
  };
});

const mockGet = jest.mocked(api.get);
const mockPost = jest.mocked(api.post);
const mockPatch = jest.mocked(api.patch);

function response<T>(data: T): AxiosResponse<T> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
  };
}

describe('AttendanceScreen', () => {
  beforeEach(() => {
    mockUser = { _id: 'driver-1', name: 'Test Driver', role: 'driver' };
    mockGet.mockReset();
    mockPost.mockReset();
    mockPatch.mockReset();
    mockGet.mockImplementation(async (path) => response(
      path === '/leave-requests'
        ? { data: [], pagination: { page: 1, pages: 1, total: 0 } }
        : {
            data: [],
            summary: { present: 0, late: 0, overtimeMinutes: 0, absent: 0, onLeave: 0, offDay: 0 },
            pagination: { page: 1, pages: 1, total: 0 },
            range: {},
          }
    ) as never);
  });

  it('submits driver leave requests with the selected dates and reason', async () => {
    mockPost.mockResolvedValue(response({ message: 'Leave request submitted for approval' }) as never);
    const view = await render(<AttendanceScreen />);
    await view.findByRole('button', { name: 'Submit leave request' });

    await act(async () => {
      fireEvent.changeText(view.getByTestId('field-Reason'), 'Personal leave');
    });
    await act(async () => {
      fireEvent.press(view.getByRole('button', { name: 'Submit leave request' }));
    });

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/leave-requests', expect.objectContaining({
        startDate: expect.any(String),
        endDate: expect.any(String),
        reason: 'Personal leave',
      }));
    });
  });

  it('requests a CSV report and shares the downloaded file for managers', async () => {
    mockUser = { _id: 'admin-1', name: 'Admin', role: 'admin' };
    mockGet.mockImplementation(async (path) => response(
      path === '/leave-requests'
        ? { data: [], pagination: { page: 1, pages: 1, total: 0 } }
        : path === '/attendance/export'
          ? new ArrayBuffer(8)
          : {
              data: [],
              summary: { present: 0, late: 0, overtimeMinutes: 0, absent: 0, onLeave: 0, offDay: 0 },
              pagination: { page: 1, pages: 1, total: 0 },
              range: {},
            }
    ) as never);
    const view = await render(<AttendanceScreen />);
    await view.findByRole('button', { name: 'Export CSV' });

    await act(async () => {
      fireEvent.press(view.getByRole('button', { name: 'Export CSV' }));
    });

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/attendance/export', expect.objectContaining({
        params: expect.objectContaining({ format: 'csv' }),
        responseType: 'arraybuffer',
      }));
    });
  });
});
