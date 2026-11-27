import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, expect, it } from '@jest/globals';
import { ApiError, mapApiError } from '../lib/api';

function responseError(data: unknown, status: number): AxiosError {
  const response: AxiosResponse<unknown> = {
    data,
    status,
    statusText: 'Request failed',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
  };
  return new AxiosError('Request failed', undefined, undefined, undefined, response);
}

describe('mapApiError', () => {
  it('preserves the Express error message, code, status, and validation details', () => {
    const mapped = mapApiError(responseError({
      success: false,
      message: 'Invalid sign-in details',
      code: 'INVALID_CREDENTIALS',
      errors: { email: 'Enter a valid email address' },
    }, 401));

    expect(mapped).toBeInstanceOf(ApiError);
    expect(mapped.message).toBe('Invalid sign-in details');
    expect(mapped.status).toBe(401);
    expect(mapped.code).toBe('INVALID_CREDENTIALS');
    expect(mapped.errors).toEqual({ email: 'Enter a valid email address' });
  });

  it('uses a stable fallback message when the server omits one', () => {
    expect(mapApiError(responseError({}, 503)).message)
      .toBe('The server encountered an error. Please try again.');
  });

  it('maps request timeouts explicitly', () => {
    expect(mapApiError(new AxiosError('timeout', 'ECONNABORTED')).message)
      .toBe('The request timed out. Please try again.');
  });
});
