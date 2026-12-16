import { handleMockRequest } from '@/src/mocks/api';
import { handleMockGeocode } from '@/src/mocks/geocode';

let installed = false;

/**
 * Answers `/api/...` calls and Nominatim address searches locally. Images,
 * maps, and local file reads (`fetch(asset.uri)`) still use the real fetch.
 */
export const installMockFetch = (): void => {
  if (installed || typeof globalThis.fetch !== 'function') return;
  installed = true;
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/api/')) {
      return handleMockRequest(url, init) as unknown as Response;
    }
    if (url.includes('nominatim.openstreetmap.org')) {
      return handleMockGeocode(url) as unknown as Response;
    }
    return originalFetch(input, init);
  }) as typeof fetch;
};
