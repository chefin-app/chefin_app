/** The subset of `Response` that screens read from an API reply. */
export type MockResponse = {
  ok: boolean;
  status: number;
  statusText: string;
  headers: Headers;
  json: () => Promise<unknown>;
  text: () => Promise<string>;
  clone: () => MockResponse;
};

const jsonHeaders = (): Headers =>
  typeof Headers === 'function'
    ? new Headers({ 'content-type': 'application/json' })
    : ({ get: () => 'application/json' } as unknown as Headers);

export const json = (body: unknown, status = 200): MockResponse => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: status >= 200 && status < 300 ? 'OK' : 'Error',
  headers: jsonHeaders(),
  json: async () => body,
  text: async () => JSON.stringify(body),
  clone: () => json(body, status),
});

export const readBody = (init?: RequestInit): Record<string, unknown> => {
  if (typeof init?.body !== 'string' || !init.body) return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
};
