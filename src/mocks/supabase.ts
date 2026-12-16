import { DEMO_PROFILE_ID, DEMO_USER_ID, mockDb } from '@/src/mocks/fixtures';
import type { MockRow } from '@/src/mocks/db';
import { subscribeMockChanges } from '@/src/mocks/realtime';

type AuthListener = (event: string, session: MockSession | null) => void;

type MockUser = {
  id: string;
  email: string;
  phone: string;
  email_confirmed_at: string;
  phone_confirmed_at: string;
  identities: Array<{ id: string }>;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  aud: string;
  role: string;
  created_at: string;
};

type MockSession = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: MockUser;
};

const listeners = new Set<AuthListener>();

const demoUser = (): MockUser => ({
  id: DEMO_USER_ID,
  email: 'aisha@chefin.app',
  phone: '+60123456789',
  email_confirmed_at: '2026-01-12T02:00:00.000Z',
  phone_confirmed_at: '2026-01-12T02:05:00.000Z',
  identities: [{ id: 'mock-identity' }],
  app_metadata: {},
  user_metadata: { full_name: 'Aisha Rahman' },
  aud: 'authenticated',
  role: 'authenticated',
  created_at: '2026-01-12T02:00:00.000Z',
});

let currentSession: MockSession | null = null;

const notify = (event: string) => {
  listeners.forEach(listener => listener(event, currentSession));
};

const signIn = (email?: string) => {
  currentSession = {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer',
    user: { ...demoUser(), email: email?.trim() || demoUser().email },
  };
  notify('SIGNED_IN');
  return { data: { session: currentSession, user: currentSession.user }, error: null };
};

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80';

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Small base64 encoder so uploads can be shown back without the network. */
/* eslint-disable no-bitwise */
const bytesToBase64 = (bytes: Uint8Array): string => {
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index];
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const triplet = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    output += BASE64[(triplet >> 18) & 63] + BASE64[(triplet >> 12) & 63];
    output += b === undefined ? '=' : BASE64[(triplet >> 6) & 63];
    output += c === undefined ? '=' : BASE64[triplet & 63];
  }
  return output;
};
/* eslint-enable no-bitwise */

const uploadedFiles = new Map<string, string>();

const rememberUpload = (path: string, body: unknown, contentType?: string): void => {
  if (typeof body === 'string') {
    uploadedFiles.set(path, body);
    return;
  }
  const bytes =
    body instanceof ArrayBuffer
      ? new Uint8Array(body)
      : ArrayBuffer.isView(body)
        ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength)
        : null;
  if (!bytes || bytes.length === 0) return;
  uploadedFiles.set(path, `data:${contentType ?? 'image/jpeg'};base64,${bytesToBase64(bytes)}`);
};

const urlFor = (path: string): string => uploadedFiles.get(path) ?? FALLBACK_IMAGE;

export const createMockSupabase = () => ({
  auth: {
    getSession: async () => ({ data: { session: currentSession }, error: null }),
    getUser: async () => ({ data: { user: currentSession?.user ?? null }, error: null }),
    onAuthStateChange: (callback: AuthListener) => {
      listeners.add(callback);
      return {
        data: {
          subscription: {
            unsubscribe: () => listeners.delete(callback),
          },
        },
      };
    },
    signInWithPassword: async ({ email }: { email: string; password: string }) => signIn(email),
    signUp: async ({ email }: { email: string; password: string }) => signIn(email),
    signInWithOtp: async () => ({ data: {}, error: null }),
    signInWithOAuth: async () => signIn(),
    verifyOtp: async () => signIn(),
    signOut: async () => {
      currentSession = null;
      notify('SIGNED_OUT');
      return { error: null };
    },
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    updateUser: async (changes: MockRow) => {
      if (currentSession && typeof changes.email === 'string')
        currentSession.user.email = changes.email;
      return { data: { user: currentSession?.user ?? null }, error: null };
    },
    setSession: async () => signIn(),
    refreshSession: async () => ({ data: { session: currentSession }, error: null }),
    exchangeCodeForSession: async () => signIn(),
    resend: async () => ({ data: {}, error: null }),
  },
  from: (table: string) => mockDb.from(table),
  channel: (_name?: string) => {
    const unsubscribers: Array<() => void> = [];
    const channel = {
      on: (
        _type: string,
        options: { event?: string; table?: string; filter?: string },
        listener: (payload: { eventType: string; new: MockRow; old: MockRow | null }) => void
      ) => {
        unsubscribers.push(
          subscribeMockChanges({
            table: options.table ?? '',
            event: options.event ?? '*',
            filter: options.filter ?? null,
            listener,
          })
        );
        return channel;
      },
      subscribe: () => channel,
      unsubscribe: () => {
        unsubscribers.splice(0).forEach(unsubscribe => unsubscribe());
        return Promise.resolve('ok');
      },
    };
    return channel;
  },
  removeChannel: (channel?: { unsubscribe?: () => unknown }) => {
    channel?.unsubscribe?.();
    return Promise.resolve('ok');
  },
  storage: {
    from: (_bucket?: string) => ({
      upload: async (path: string, body: unknown, options?: { contentType?: string }) => {
        rememberUpload(path, body, options?.contentType);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        paths.forEach(path => uploadedFiles.delete(path));
        return { data: null, error: null };
      },
      getPublicUrl: (path: string) => ({ data: { publicUrl: urlFor(path) } }),
      createSignedUrl: async (path: string) => ({
        data: { signedUrl: urlFor(path) },
        error: null,
      }),
      download: async () => ({ data: null, error: { message: 'Not available offline.' } }),
    }),
  },
});

export const mockDemoProfileId = DEMO_PROFILE_ID;
