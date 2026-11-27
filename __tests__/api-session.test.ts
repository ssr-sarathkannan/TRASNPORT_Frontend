import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
} from 'axios';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 1,
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const secureStore = jest.requireMock<typeof import('expo-secure-store')>('expo-secure-store');
const originalAdapter = axios.defaults.adapter;
let api: typeof import('../lib/api');
let refreshAttempts = 0;
let protectedAttempts = 0;
let transientAttempts = 0;
let mutationAttempts = 0;
let failRefresh = false;

function makeResponse(config: Parameters<AxiosAdapter>[0], data: unknown, status: number): AxiosResponse {
  return {
    config,
    data,
    status,
    statusText: status === 200 ? 'OK' : 'Request failed',
    headers: new AxiosHeaders(),
  };
}

const adapter: AxiosAdapter = async (config) => {
  if (config.url === '/auth/refresh') {
    refreshAttempts += 1;
    if (failRefresh) {
      const response = makeResponse(config, {
        success: false,
        message: 'Session expired.',
        code: 'SESSION_EXPIRED',
      }, 401);
      throw new AxiosError('Session expired.', undefined, config, undefined, response);
    }
    return makeResponse(config, {
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      user: { _id: 'user-1', name: 'Test User' },
    }, 200);
  }

  if (config.url === '/protected') {
    protectedAttempts += 1;
    if (config.headers.get('Authorization') !== 'Bearer new-access') {
      const response = makeResponse(config, {
        success: false,
        message: 'Access token expired.',
        code: 'TOKEN_EXPIRED',
      }, 401);
      throw new AxiosError('Access token expired.', undefined, config, undefined, response);
    }
    return makeResponse(config, { ok: true }, 200);
  }

  if (config.url === '/transient') {
    transientAttempts += 1;
    const status = transientAttempts === 1 ? 503 : 200;
    const response = makeResponse(config, { ok: true }, status);
    if (status >= 400) throw new AxiosError('Unavailable.', undefined, config, undefined, response);
    return response;
  }

  if (config.url === '/mutation') {
    mutationAttempts += 1;
    const response = makeResponse(config, { message: 'Unavailable.' }, 503);
    throw new AxiosError('Unavailable.', undefined, config, undefined, response);
  }

  throw new Error(`Unexpected request: ${config.url}`);
};

beforeAll(() => {
  axios.defaults.adapter = adapter;
  api = jest.requireActual<typeof import('../lib/api')>('../lib/api');
});

beforeEach(() => {
  refreshAttempts = 0;
  protectedAttempts = 0;
  transientAttempts = 0;
  mutationAttempts = 0;
  failRefresh = false;
  jest.mocked(secureStore.getItemAsync).mockReset().mockResolvedValue('old-refresh');
  jest.mocked(secureStore.setItemAsync).mockReset().mockResolvedValue(undefined);
  jest.mocked(secureStore.deleteItemAsync).mockReset().mockResolvedValue(undefined);
  api.setAccessToken('old-access');
  api.setAuthCallbacks({ onExpired: jest.fn(), onUpdated: jest.fn() });
});

afterAll(() => {
  axios.defaults.adapter = originalAdapter;
});

describe('API session handling', () => {
  it('shares one refresh request between concurrent expired-token requests', async () => {
    const onUpdated = jest.fn();
    api.setAuthCallbacks({ onExpired: jest.fn(), onUpdated });

    const responses = await Promise.all([
      api.default.get('/protected'),
      api.default.get('/protected'),
    ]);

    expect(responses.map(({ data }) => data)).toEqual([{ ok: true }, { ok: true }]);
    expect(refreshAttempts).toBe(1);
    expect(protectedAttempts).toBe(4);
    expect(jest.mocked(secureStore.setItemAsync)).toHaveBeenCalledWith(
      'psg-transport-refresh-token',
      'new-refresh',
      { keychainAccessible: 1 },
    );
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('clears local session and notifies auth when refresh fails', async () => {
    failRefresh = true;
    const onExpired = jest.fn();
    api.setAuthCallbacks({ onExpired, onUpdated: jest.fn() });

    await expect(api.default.get('/protected')).rejects.toMatchObject({
      message: 'Session expired.',
      status: 401,
    });

    expect(refreshAttempts).toBe(1);
    expect(jest.mocked(secureStore.deleteItemAsync)).toHaveBeenCalledWith('psg-transport-refresh-token');
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('retries transient failures for idempotent calls but not mutations', async () => {
    await expect(api.default.get('/transient')).resolves.toMatchObject({ data: { ok: true } });
    expect(transientAttempts).toBe(2);

    const mutationError: unknown = await api.default.post('/mutation').catch((error: unknown) => error);
    expect(mutationError).toBeInstanceOf(api.ApiError);
    if (!(mutationError instanceof api.ApiError)) throw new Error('Expected the API error mapper to reject the request.');
    expect(mutationError.status).toBe(503);
    expect(mutationAttempts).toBe(1);
  });
});
