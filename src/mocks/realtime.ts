import type { MockRow } from '@/src/mocks/db';

type ChangeListener = (payload: { eventType: string; new: MockRow; old: MockRow | null }) => void;

type Subscription = {
  table: string;
  event: string;
  filter: string | null;
  listener: ChangeListener;
};

const subscriptions = new Set<Subscription>();

/** Registers a `postgres_changes` listener the way the Supabase client would. */
export const subscribeMockChanges = (subscription: Subscription): (() => void) => {
  subscriptions.add(subscription);
  return () => subscriptions.delete(subscription);
};

const matchesFilter = (filter: string | null, row: MockRow): boolean => {
  if (!filter) return true;
  const match = filter.match(/^([a-z_]+)=eq\.(.+)$/i);
  if (!match) return true;
  return String(row[match[1]] ?? '') === match[2];
};

/** Pushes a new row to every live listener, so screens update without a refresh. */
export const emitMockInsert = (table: string, row: MockRow): void => {
  subscriptions.forEach(subscription => {
    if (subscription.table !== table) return;
    if (subscription.event !== '*' && subscription.event !== 'INSERT') return;
    if (!matchesFilter(subscription.filter, row)) return;
    try {
      subscription.listener({ eventType: 'INSERT', new: row, old: null });
    } catch (error) {
      console.warn('[mocks] realtime listener failed', error);
    }
  });
};
