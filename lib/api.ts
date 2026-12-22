import axios, {
  type AxiosError,
  type AxiosRequestConfig,
} from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { User } from './types';

const renderApiUrl = process.env.EXPO_PUBLIC_API_URL_RENDER?.trim() || process.env.EXPO_PUBLIC_API_URL?.trim();
const defaultLocalApiUrl = Platform.OS === 'android'
  ? 'http://10.0.2.2:5000/api'
  : 'http://localhost:5000/api';
const localApiUrl = (
  Platform.OS === 'android'
    ? process.env.EXPO_PUBLIC_API_URL_LOCAL_ANDROID?.trim() || process.env.EXPO_PUBLIC_API_URL_LOCAL?.trim()
    : process.env.EXPO_PUBLIC_API_URL_LOCAL?.trim()
) || defaultLocalApiUrl;
const selectedApiTarget = process.env.EXPO_PUBLIC_API_TARGET?.trim().toLowerCase();
const apiTarget = selectedApiTarget || (renderApiUrl ? 'render' : 'local');
if (apiTarget !== 'local' && apiTarget !== 'render') {
  throw new Error('EXPO_PUBLIC_API_TARGET must be either "local" or "render".');
}
const configuredApiUrl = apiTarget === 'local' ? localApiUrl : renderApiUrl;
if (!configuredApiUrl) {
  throw new Error('Set EXPO_PUBLIC_API_URL_RENDER when EXPO_PUBLIC_API_TARGET is "render".');
}
const configuredBaseUrl = configuredApiUrl.replace(/\/+$/, '');
const appEnvironment = process.env.EXPO_PUBLIC_APP_ENV?.trim().toLowerCase();
const isDeployedBuild = appEnvironment
  ? appEnvironment !== 'development'
  : process.env.NODE_ENV === 'production';
let parsedApiUrl: URL;
try {
  parsedApiUrl = new URL(configuredBaseUrl);
} catch {
  throw new Error('The selected API URL must be an absolute HTTP(S) URL.');
}
if (!['http:', 'https:'].includes(parsedApiUrl.protocol)) {
  throw new Error('The selected API URL must use HTTP or HTTPS.');
}
if (parsedApiUrl.pathname.replace(/\/+$/, '') !== '/api' || parsedApiUrl.search || parsedApiUrl.hash) {
  throw new Error('The selected API URL must point to the API root ending in /api, without extra path text, query parameters, or a fragment.');
}
if (isDeployedBuild && parsedApiUrl.protocol !== 'https:') {
  throw new Error('Deployed builds require the selected API URL to use HTTPS.');
}

export const API_URL = configuredBaseUrl;
const REFRESH_KEY = 'psg-transport-refresh-token';
const REQUEST_TIMEOUT_MS = 20000;
const MAX_IDEMPOTENT_RETRIES = 2;
const MAX_RETRY_DELAY_MS = 5000;
const isWeb = Platform.OS === 'web';
const client = axios.create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: isWeb,
});
const authClient = axios.create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT_MS,
  withCredentials: isWeb,
});

let accessToken: string | null = null;
let sessionVersion = 0;
let refreshPromise: Promise<string> | null = null;
let storageQueue: Promise<void> = Promise.resolve();
let onSessionExpired = () => {};
let onSessionUpdated = (_user: User) => {};

export type SessionData = { accessToken: string; refreshToken?: string; user: User };
type ApiErrorPayload = {
  message?: unknown;
  code?: unknown;
  errors?: unknown;
};

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    _accessToken?: string | null;
    _authRetry?: boolean;
    _retryCount?: number;
  }
}

export class ApiError extends Error {
  status?: number;
  code?: string;
  errors?: unknown;

  constructor(message: string, status?: number, code?: string, errors?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function defaultStatusMessage(status?: number): string {
  switch (status) {
    case 400:
    case 422:
      return 'The request could not be validated.';
    case 401:
      return 'Your session has expired. Please sign in again.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 404:
      return 'The requested resource could not be found.';
    case 409:
      return 'This request conflicts with the current data.';
    case 429:
      return 'Too many requests. Please try again shortly.';
    default:
      return status && status >= 500
        ? 'The server encountered an error. Please try again.'
        : 'The request could not be completed.';
  }
}

export function mapApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const status = error.response?.status;
    const payload = error.response?.data;
    if (error.code === 'ERR_CANCELED') {
      return new ApiError('The request was cancelled.', undefined, error.code);
    }
    const message = isRecord(payload) && typeof payload.message === 'string' && payload.message.trim()
      ? payload.message
      : !error.response && (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
        ? 'The request timed out. Please try again.'
        : !error.response
          ? 'Cannot reach the server. Check your API URL and network connection.'
          : defaultStatusMessage(status);
    const code = isRecord(payload) && typeof payload.code === 'string'
      ? payload.code
      : error.code;
    const errors = isRecord(payload) ? payload.errors : undefined;
    return new ApiError(message, status, code, errors);
  }

  if (error instanceof Error) return new ApiError(error.message);
  return new ApiError('Something went wrong. Please try again.');
}

export function getErrorMessage(error: unknown): string {
  return mapApiError(error).message;
}

function serializeStorage<T>(operation: () => Promise<T>): Promise<T> {
  const result = storageQueue.then(operation, operation);
  storageQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readRefreshToken(): Promise<string | null> {
  if (isWeb) return null;
  return serializeStorage(() => SecureStore.getItemAsync(REFRESH_KEY));
}

export function getStoredRefreshToken(): Promise<string | null> {
  return readRefreshToken();
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
  sessionVersion += 1;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAuthCallbacks(callbacks: {
  onExpired: () => void;
  onUpdated: (user: User) => void;
}): void {
  onSessionExpired = callbacks.onExpired;
  onSessionUpdated = callbacks.onUpdated;
}

export async function saveRefreshToken(token: string): Promise<void> {
  if (isWeb) throw new ApiError('Web refresh tokens are managed by secure HTTP-only cookies.');
  await serializeStorage(() => SecureStore.setItemAsync(REFRESH_KEY, token, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  }));
}

export async function clearStoredSession(): Promise<void> {
  accessToken = null;
  sessionVersion += 1;
  await serializeStorage(async () => {
    if (isWeb) {
      if (typeof window !== 'undefined') window.sessionStorage.removeItem(REFRESH_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(REFRESH_KEY);
  });
}

function isSessionData(value: unknown, nativeClient: boolean): value is SessionData {
  if (!isRecord(value) || !isRecord(value.user)) return false;
  const hasAccessToken = typeof value.accessToken === 'string' && value.accessToken.length > 0;
  const hasRefreshToken = typeof value.refreshToken === 'string' && value.refreshToken.length > 0;
  return hasAccessToken && (nativeClient ? hasRefreshToken : true);
}

export async function refreshStoredSession(): Promise<SessionData | null> {
  const versionAtStart = sessionVersion;
  const nativeClient = !isWeb;
  const storedToken = nativeClient ? await readRefreshToken() : null;
  if (nativeClient && !storedToken) return null;
  if (sessionVersion !== versionAtStart) return null;

  let data: unknown;
  try {
    const body = nativeClient ? { client: 'native', refreshToken: storedToken } : {};
    const response = await authClient.post<SessionData>('/auth/refresh', body);
    data = response.data;
  } catch (error: unknown) {
    throw mapApiError(error);
  }

  if (!isSessionData(data, nativeClient)) {
    throw new ApiError('The server returned an incomplete session response.');
  }
  if (sessionVersion !== versionAtStart) return null;

  if (nativeClient) {
    if (!data.refreshToken) throw new ApiError('The server returned an incomplete session response.');
    await saveRefreshToken(data.refreshToken);
  }
  if (sessionVersion !== versionAtStart) return null;

  setAccessToken(data.accessToken);
  return data;
}

async function expireSessionAfterRefreshFailure(error: unknown): Promise<never> {
  let mappedError = mapApiError(error);
  try {
    await clearStoredSession();
  } catch (storageError: unknown) {
    mappedError = mapApiError(storageError);
  } finally {
    onSessionExpired();
  }
  throw mappedError;
}

function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = refreshStoredSession()
      .then((session) => {
        if (!session) throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
        onSessionUpdated(session.user);
        return session.accessToken;
      })
      .catch(expireSessionAfterRefreshFailure)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function isRefreshRequest(url?: string): boolean {
  return Boolean(url && /(?:^|\/)auth\/refresh(?:\?|$)/.test(url));
}

function isIdempotent(config: AxiosRequestConfig): boolean {
  return ['get', 'head', 'options', 'put', 'delete'].includes((config.method || 'get').toLowerCase());
}

function retryDelay(error: AxiosError, retryCount: number): number {
  const retryAfter = error.response?.headers?.['retry-after'];
  if (typeof retryAfter === 'string') {
    const seconds = Number(retryAfter);
    const delay = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(delay) && delay > 0) return Math.min(delay, MAX_RETRY_DELAY_MS);
  }
  const backoff = 250 * (2 ** retryCount);
  return Math.min(backoff + Math.floor(Math.random() * 150), MAX_RETRY_DELAY_MS);
}

function isRetryableFailure(error: AxiosError): boolean {
  if (error.code === 'ERR_CANCELED') return false;
  if (!error.response) {
    return [
      'ECONNABORTED',
      'ECONNRESET',
      'ETIMEDOUT',
      'ERR_NETWORK',
    ].includes(error.code || '');
  }
  return [408, 425, 429, 500, 502, 503, 504].includes(error.response.status);
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

client.interceptors.request.use((config) => {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  else config.headers.delete('Authorization');
  config._accessToken = accessToken;
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError<ApiErrorPayload>(error)) return Promise.reject(mapApiError(error));

    const config = error.config;
    const expiredAccessToken = error.response?.status === 401 &&
      isRecord(error.response.data) &&
      error.response.data.code === 'TOKEN_EXPIRED';

    if (config && expiredAccessToken && !config._authRetry && !isRefreshRequest(config.url)) {
      config._authRetry = true;
      try {
        const latestToken = config._accessToken !== accessToken && accessToken
          ? accessToken
          : await refreshAccessToken();
        config.headers.set('Authorization', `Bearer ${latestToken}`);
        return client(config);
      } catch (refreshError: unknown) {
        return Promise.reject(mapApiError(refreshError));
      }
    }

    if (
      config &&
      isIdempotent(config) &&
      isRetryableFailure(error) &&
      (config._retryCount || 0) < MAX_IDEMPOTENT_RETRIES
    ) {
      const retryCount = config._retryCount || 0;
      config._retryCount = retryCount + 1;
      await wait(retryDelay(error, retryCount));
      return client(config);
    }

    return Promise.reject(mapApiError(error));
  },
);

export function loginSession(identifier: string, password: string, method: 'email' | 'phone') {
  const credentials = method === 'phone' ? { phone: identifier } : { email: identifier };
  const body = isWeb
    ? { ...credentials, password }
    : { ...credentials, password, client: 'native' };
  return client.post<SessionData>('/auth/login', body);
}

export default client;
