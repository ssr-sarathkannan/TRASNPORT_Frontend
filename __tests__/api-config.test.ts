import { describe, expect, it, jest } from '@jest/globals';

describe('API URL configuration', () => {
  it('rejects a malformed API base path instead of sending requests to an encoded route', () => {
    const previousUrl = process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:5000/api Concurrent assignments can still race';
    try {
      expect(() => jest.isolateModules(() => {
        require('../lib/api');
      })).toThrow('EXPO_PUBLIC_API_URL must point to the API root ending in /api');
    } finally {
      if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    }
  });
});
