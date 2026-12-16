/**
 * True when the app should answer every API and Supabase call from local sample
 * data instead of contacting the backend. This is the default so that any start
 * command (`npm start`, `npm run ios`, `npx expo start`) works without a server.
 * Set `EXPO_PUBLIC_USE_MOCKS=false` (what `npm run start:live` does) for the real
 * backend and Supabase.
 */
export const isMockMode = process.env.EXPO_PUBLIC_USE_MOCKS !== 'false';
