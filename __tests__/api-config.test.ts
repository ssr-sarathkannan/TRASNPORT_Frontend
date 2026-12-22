import { describe, expect, it, jest } from '@jest/globals';

const apiEnvironmentKeys = [
  'EXPO_PUBLIC_API_TARGET',
  'EXPO_PUBLIC_API_URL_LOCAL',
  'EXPO_PUBLIC_API_URL_LOCAL_ANDROID',
  'EXPO_PUBLIC_API_URL_RENDER',
  'EXPO_PUBLIC_API_URL',
];

function loadApiUrl(values: Record<string, string>) {
  const previous = new Map(apiEnvironmentKeys.map((key) => [key, process.env[key]]));
  for (const key of apiEnvironmentKeys) delete process.env[key];
  for (const [key, value] of Object.entries(values)) process.env[key] = value;

  try {
    let apiUrl = '';
    jest.isolateModules(() => {
      apiUrl = jest.requireActual<typeof import('../lib/api')>('../lib/api').API_URL;
    });
    return apiUrl;
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe('API URL configuration', () => {
  it('rejects a malformed API base path instead of sending requests to an encoded route', () => {
    expect(() => loadApiUrl({
      EXPO_PUBLIC_API_TARGET: 'render',
      EXPO_PUBLIC_API_URL_RENDER: 'http://localhost:5000/api Concurrent assignments can still race',
    })).toThrow('The selected API URL must point to the API root ending in /api');
  });

  it('switches between local and Render endpoints using the API target', () => {
    expect(loadApiUrl({
      EXPO_PUBLIC_API_TARGET: 'local',
      EXPO_PUBLIC_API_URL_LOCAL: 'http://localhost:5000/api',
      EXPO_PUBLIC_API_URL_RENDER: 'https://transport.example/api',
    })).toBe('http://localhost:5000/api');

    expect(loadApiUrl({
      EXPO_PUBLIC_API_TARGET: 'render',
      EXPO_PUBLIC_API_URL_LOCAL: 'http://localhost:5000/api',
      EXPO_PUBLIC_API_URL_RENDER: 'https://transport.example/api',
    })).toBe('https://transport.example/api');
  });
});
