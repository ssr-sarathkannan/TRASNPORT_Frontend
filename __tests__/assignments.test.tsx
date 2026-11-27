import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AxiosHeaders, type AxiosResponse } from 'axios';
import AssignmentsScreen from '../app/assignments';
import api from '../lib/api';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { _id: 'manager-1', role: 'admin' } }),
}));
jest.mock('../lib/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), patch: jest.fn() },
  getErrorMessage: (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.',
}));
jest.mock('../components/ui', () => {
  const React = require('react');
  const { Pressable, Text, TextInput, View } = require('react-native');
  const Input = ({ label, value, onChangeText, testID }: {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    testID: string;
  }) => <TextInput accessibilityLabel={label} testID={testID} value={value} onChangeText={onChangeText} />;
  return {
    ActionButton: ({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={disabled}>
        <Text>{title}</Text>
      </Pressable>
    ),
    Card: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    ChoiceField: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
      <Input label={label} testID={`choice-${label}`} value={value} onChangeText={onChange} />
    ),
    DateTimeField: ({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) => (
      <Input label={label} testID={`date-${label}`} value={value} onChangeText={onChangeText} />
    ),
    Field: ({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) => (
      <Input label={label} testID={`field-${label}`} value={value} onChangeText={onChangeText} />
    ),
    Heading: ({ title }: { title: string }) => <Text>{title}</Text>,
    Loading: ({ label }: { label: string }) => <Text>{label}</Text>,
    Notice: ({ children }: { children: React.ReactNode }) => <Text>{children}</Text>,
    Pagination: () => null,
    Screen: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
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

const emptyAssignments = {
  data: [],
  pagination: { page: 1, pages: 1, total: 0 },
};

const available = {
  data: {
    vehicles: [{ _id: 'vehicle-1', regNo: 'TN01AB1234', seatingCapacity: 10 }],
    drivers: [{ _id: 'driver-1', name: 'Test Driver' }],
  },
};

describe('AssignmentsScreen', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockGet.mockImplementation(async (path) => response(
      path === '/vehicle-assignments/availability' ? available : emptyAssignments
    ) as never);
    mockPost.mockResolvedValue(response({ data: {} }));
  });

  it('refreshes availability for a selected time window and submits that window', async () => {
    const view = await render(<AssignmentsScreen />);
    fireEvent.press(await view.findByRole('button', { name: 'Create assignment' }));

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/vehicle-assignments/availability', { params: {} });
    });

    const startAt = '2035-07-01T10:00';
    const endAt = '2035-07-01T12:00';
    await act(async () => {
      fireEvent.changeText(view.getByTestId('date-Start time (optional)'), startAt);
    });
    await act(async () => {
      fireEvent.changeText(view.getByTestId('date-End time (optional)'), endAt);
    });

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/vehicle-assignments/availability', {
        params: {
          startAt: new Date(`${startAt}:00`).toISOString(),
          endAt: new Date(`${endAt}:00`).toISOString(),
        },
      });
    });

    fireEvent.changeText(view.getByTestId('choice-Available vehicle'), 'vehicle-1');
    fireEvent.changeText(view.getByTestId('choice-Available driver'), 'driver-1');
    fireEvent.press(view.getByRole('button', { name: 'Create assignment' }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/vehicle-assignments', {
        vehicle: 'vehicle-1',
        driver: 'driver-1',
        purpose: undefined,
        notes: undefined,
        startAt: new Date(`${startAt}:00`).toISOString(),
        endAt: new Date(`${endAt}:00`).toISOString(),
      });
    });
  });
});
