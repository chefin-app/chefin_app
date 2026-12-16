import {
  ACTIVE_ORDER_ID,
  COMPLETED_ORDER_ID,
  COOK_READY_ORDER_ID,
  COOK_UNREVIEWED_ORDER_ID,
  DANIEL_USER_ID,
  DEMO_USER_ID,
  INCOMING_ORDER_ID,
  MILD_OPTION_ID,
  NASI_LEMAK_ID,
  READY_ORDER_ID,
  SPICE_GROUP_ID,
  mockDb,
  resetMockDb,
} from '@/src/mocks/fixtures';
import { handleMockRequest } from '@/src/mocks/api';
import { handleMockGeocode } from '@/src/mocks/geocode';
import { createMockSupabase } from '@/src/mocks/supabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

const call = async (
  path: string,
  init?: { method?: string; body?: unknown }
): Promise<{ status: number; ok: boolean; body: Json }> => {
  const response = await handleMockRequest(`http://127.0.0.1:8000${path}`, {
    method: init?.method ?? 'GET',
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  return { status: response.status, ok: response.ok, body: (await response.json()) as Json };
};

describe('sample-data API', () => {
  beforeEach(() => {
    resetMockDb();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('routes a URL built from an unset EXPO_PUBLIC_API_URL', async () => {
    const response = await handleMockRequest('undefined/api/account/status');
    expect(response.ok).toBe(true);
    expect(((await response.json()) as Json).account.status).toBe('active');
  });

  it('returns a visible 404 for an unknown read', async () => {
    const { status, body } = await call('/api/not-a-route');
    expect(status).toBe(404);
    expect(body.error).toContain('/api/not-a-route');
  });

  it('expands option selections and keeps the cart price at checkout', async () => {
    const { status, body } = await call('/api/orders', {
      method: 'POST',
      body: {
        fulfillmentType: 'pickup',
        paymentMethod: 'cook_qr',
        items: [
          {
            listingId: NASI_LEMAK_ID,
            quantity: 2,
            pickupDate: '2026-12-20',
            pickupTime: '2026-12-20T04:00:00.000Z',
            priceAtOrder: 14,
            selectedOptions: [{ groupId: SPICE_GROUP_ID, optionIds: [MILD_OPTION_ID] }],
          },
        ],
      },
    });
    expect(status).toBe(201);
    const order = body.orders[0];
    expect(order.total_price).toBe(28);
    expect(order.selected_options).toEqual([
      expect.objectContaining({
        groupName: 'Spice level',
        options: [expect.objectContaining({ optionName: 'Mild', priceDelta: 0 })],
      }),
    ]);
    const payment = await call(`/api/direct-payments/orders/${order.id}`);
    expect(payment.body.payment.isCook).toBe(false);
    expect(payment.body.payment.state).toBe('awaiting_acceptance');
  });

  it('adds a surcharge only when the cart did not already include it', async () => {
    const { body } = await call('/api/orders', {
      method: 'POST',
      body: {
        items: [
          {
            listingId: NASI_LEMAK_ID,
            quantity: 1,
            selectedOptions: [
              { groupId: SPICE_GROUP_ID, optionIds: ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2'] },
            ],
          },
        ],
      },
    });
    expect(body.orders[0].total_price).toBe(16);
  });

  it('creates a delivery job for delivery checkouts', async () => {
    const { body } = await call('/api/orders', {
      method: 'POST',
      body: {
        fulfillmentType: 'delivery',
        deliveryJobIds: ['99999999-9999-4999-8999-999999999990'],
        items: [{ listingId: NASI_LEMAK_ID, quantity: 1, priceAtOrder: 14 }],
      },
    });
    const order = body.orders[0];
    expect(order.delivery_job_id).toBe('99999999-9999-4999-8999-999999999990');
    const { data } = await mockDb
      .from('orders')
      .select('id, delivery_jobs(status)')
      .eq('id', order.id)
      .single();
    expect((data as Json).delivery_jobs.status).toBe('pending_booking');
  });

  it('shows the cook controls only to the cook of the order', async () => {
    const incoming = await call(`/api/direct-payments/orders/${INCOMING_ORDER_ID}`);
    expect(incoming.body.payment.isCook).toBe(true);
    const active = await call(`/api/direct-payments/orders/${ACTIVE_ORDER_ID}`);
    expect(active.body.payment.isCook).toBe(false);
    const completed = await call(`/api/direct-payments/orders/${COMPLETED_ORDER_ID}`);
    expect(completed.ok).toBe(true);
    expect(completed.body.payment.state).toBe('confirmed');
  });

  it('completes an order with a four-digit pickup code and notifies the buyer', async () => {
    const handoff = await call(`/api/orders/${COOK_READY_ORDER_ID}/pickup-handoff`);
    expect(handoff.body.handoff.code).toMatch(/^\d{4}$/);

    const wrong = await call(`/api/orders/${COOK_READY_ORDER_ID}/pickup-handoff/verify`, {
      method: 'POST',
      body: { code: '0000' },
    });
    expect(wrong.status).toBe(400);

    const right = await call(`/api/orders/${COOK_READY_ORDER_ID}/pickup-handoff/verify`, {
      method: 'POST',
      body: { code: handoff.body.handoff.code },
    });
    expect(right.ok).toBe(true);
    const order = mockDb.rows('orders').find(row => row.id === COOK_READY_ORDER_ID);
    expect(order?.status).toBe('completed');
    expect(order?.completed_at).toEqual(expect.any(String));
    const notification = mockDb
      .rows('notifications')
      .find(row => row.type === 'review_request' && row.user_id === DANIEL_USER_ID);
    expect((notification?.data as Json).order_id).toBe(COOK_READY_ORDER_ID);
  });

  it('gives the buyer a pickup code on a ready order', async () => {
    const { ok, body } = await call(`/api/orders/${READY_ORDER_ID}/pickup-handoff`);
    expect(ok).toBe(true);
    expect(body.handoff.code).toMatch(/^\d{4}$/);
    expect(body.handoff.canRegenerate).toBe(true);
  });

  it('describes pickup coordination from the right side of the order', async () => {
    const buyer = await call(`/api/orders/${ACTIVE_ORDER_ID}/pickup-coordination`);
    expect(buyer.body.pickupPoint.name).toBe("Mei's Noodles");
    expect(buyer.body.contact.name).toBe('Mei Tan');
    expect(buyer.body.sender.role).toBe('buyer');

    const cook = await call(`/api/orders/${INCOMING_ORDER_ID}/pickup-coordination`);
    expect(cook.body.contact.name).toBe('Daniel Lim');
    expect(cook.body.sender).toEqual({ name: 'Aisha Rahman', role: 'cook' });
  });

  it('stores refund requests and enforces the window', async () => {
    const before = await call(`/api/orders/${COMPLETED_ORDER_ID}/refund-request`);
    expect(before.body.policy.eligible).toBe(true);
    const created = await call(`/api/orders/${COMPLETED_ORDER_ID}/refund-request`, {
      method: 'POST',
      body: { reasonCode: 'missing_items', reasonDetails: 'One kuih short.' },
    });
    expect(created.status).toBe(201);
    const after = await call(`/api/orders/${COMPLETED_ORDER_ID}/refund-request`);
    expect(after.body.request.reason_code).toBe('missing_items');

    const old = await call(`/api/orders/${COOK_UNREVIEWED_ORDER_ID}/refund-request`);
    expect(old.body.policy.eligible).toBe(false);
  });

  it('reads and writes dish reviews', async () => {
    const existing = await call(`/api/reviews/order/${COMPLETED_ORDER_ID}`);
    expect(existing.body.review.rating).toBe(5);
    const duplicate = await call('/api/reviews', {
      method: 'POST',
      body: { orderId: COMPLETED_ORDER_ID, rating: 4 },
    });
    expect(duplicate.status).toBe(409);
    const fresh = await call('/api/reviews', {
      method: 'POST',
      body: { orderId: ACTIVE_ORDER_ID, rating: 4, comment: 'Good noodles.' },
    });
    expect(fresh.status).toBe(201);
    expect(mockDb.rows('reviews').some(row => row.order_id === ACTIVE_ORDER_ID)).toBe(true);
  });

  it('tracks reports per target', async () => {
    const none = await call(`/api/reports/status/listing/${NASI_LEMAK_ID}`);
    expect(none.body.reported).toBe(false);
    const created = await call('/api/reports', {
      method: 'POST',
      body: { targetType: 'listing', targetId: NASI_LEMAK_ID, reason: 'misleading' },
    });
    expect(created.status).toBe(201);
    const duplicate = await call('/api/reports', {
      method: 'POST',
      body: { targetType: 'listing', targetId: NASI_LEMAK_ID, reason: 'misleading' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('DUPLICATE_REPORT');
    const moderation = await call('/api/admin/moderation?status=open');
    expect(moderation.body.counts.pending).toBe(1);
    expect(moderation.body.reports[0].target_label).toBe('Nasi lemak ayam');
  });

  it('summarises buyers for the cook', async () => {
    const summary = await call(
      `/api/customer-reviews/customer-summary/${INCOMING_ORDER_ID}?limit=3`
    );
    expect(summary.body.count).toBe(1);
    expect(summary.body.recentReviews[0].comment).toContain('on time');
    const status = await call('/api/customer-reviews/status');
    expect(status.body.reviewedOrderIds).toHaveLength(1);
    const order = await call(`/api/customer-reviews/order/${COOK_UNREVIEWED_ORDER_ID}`);
    expect(order.body.order.customerName).toBe('Daniel Lim');
    expect(order.body.review).toBeNull();
    const written = await call('/api/customer-reviews', {
      method: 'POST',
      body: {
        orderId: COOK_UNREVIEWED_ORDER_ID,
        punctualityRating: 5,
        communicationRating: 5,
        handoverRating: 5,
        tags: ['on_time'],
      },
    });
    expect(written.status).toBe(201);
    expect(written.body.review.punctuality_rating).toBe(5);
  });

  it('persists cook menu changes', async () => {
    await call(`/api/availability/cook/listings/${NASI_LEMAK_ID}/settings`, {
      method: 'PATCH',
      body: { dailyStockLimit: 5 },
    });
    await call(`/api/availability/cook/listings/${NASI_LEMAK_ID}/orders`, {
      method: 'PATCH',
      body: { available: false },
    });
    const menu = await call('/api/availability/cook/menu');
    const dish = menu.body.dishes.find((item: Json) => item.id === NASI_LEMAK_ID);
    expect(dish.dailyStockLimit).toBe(5);
    expect(dish.state).toBe('sold_out');
    expect(menu.body.sellingSchedules).toHaveLength(1);

    const hours = await call('/api/availability/cook/opening-hours', {
      method: 'PUT',
      body: {
        windows: [{ isoWeekday: 1, enabled: true, opensAt: '10:00', closesAt: '15:00' }],
      },
    });
    expect(hours.body.openingHours[0]).toMatchObject({ isoWeekday: 1, opensAt: '10:00' });
    const special = await call('/api/availability/cook/special-hours', {
      method: 'PUT',
      body: { dates: ['2026-12-25'], description: 'Christmas', isClosed: true, windows: [] },
    });
    expect(special.body.specialHours).toEqual([
      expect.objectContaining({ serviceDate: '2026-12-25', isClosed: true }),
    ]);

    const created = await call('/api/cook-menu/option-groups', {
      method: 'POST',
      body: {
        name: 'Add-ons',
        selectionType: 'multiple',
        minSelect: 0,
        maxSelect: 2,
        options: [{ name: 'Extra egg', priceDelta: 1.5 }],
        listingIds: [NASI_LEMAK_ID],
      },
    });
    expect(created.status).toBe(201);
    const groups = await call('/api/cook-menu/option-groups');
    expect(groups.body.groups.map((group: Json) => group.name)).toEqual(['Spice level', 'Add-ons']);
    await call(`/api/cook-menu/option-groups/${created.body.group.id}`, { method: 'DELETE' });
    const remaining = await call('/api/cook-menu/option-groups');
    expect(remaining.body.groups).toHaveLength(1);
  });

  it('serves every admin page with the fields it renders', async () => {
    const orders = await call('/api/admin/orders?filter=all&page=1&pageSize=25');
    expect(orders.body.counts.all).toBe(8);
    expect(orders.body.stats.totalOrders).toBe(8);
    expect(orders.body.pagination.totalItems).toBe(8);
    const details = await call(`/api/admin/orders/${INCOMING_ORDER_ID}`);
    expect(details.body.order.customer.name).toBe('Daniel Lim');
    expect(details.body.order.lines[0].selectedOptions[0].optionName).toBe('Mild');

    const users = await call('/api/admin/users?filter=all');
    expect(users.body.stats.totalUsers).toBe(5);
    expect(users.body.users[0].reportCount).toBe(0);
    const user = await call(`/api/admin/users/${DEMO_USER_ID}`);
    expect(user.body.user.displayId).toEqual(expect.any(String));

    const cooks = await call('/api/admin/cooks?filter=all');
    expect(cooks.body.stats.totalCooks).toBe(4);
    const cook = await call(`/api/admin/cooks/${DEMO_USER_ID}`);
    expect(cook.body.cook.restaurantName).toBe("Aisha's Kitchen");

    const dishes = await call('/api/admin/dishes?filter=all');
    expect(dishes.body.dishes).toHaveLength(5);
    const dish = await call(`/api/admin/dishes/${NASI_LEMAK_ID}`);
    expect(dish.body.dish.displayId).toEqual(expect.any(String));

    const payments = await call('/api/admin/payments?filter=all');
    expect(payments.body.counts.all).toBe(8);
    const payment = await call(`/api/admin/payments/${INCOMING_ORDER_ID}`);
    expect(payment.body.payment.transactionCode).toMatch(/^DP-/);

    const overview = await call('/api/admin/overview?period=30d');
    expect(overview.body.summary.totalOrders).toBe(8);
  });

  it('answers address searches offline', async () => {
    const response = await handleMockGeocode(
      'https://nominatim.openstreetmap.org/search?q=Bangsar&format=json&limit=1&countrycodes=my'
    );
    const results = (await response.json()) as Json[];
    expect(results).toHaveLength(1);
    expect(results[0].display_name).toContain('Bangsar');
    expect(Number(results[0].lat)).toBeCloseTo(3.129, 2);
  });

  it('remembers uploads and pushes realtime inserts', async () => {
    const supabase = createMockSupabase();
    await supabase.storage
      .from('avatars')
      .upload('avatars/demo.png', new Uint8Array([1, 2, 3]).buffer, { contentType: 'image/png' });
    expect(
      supabase.storage.from('avatars').getPublicUrl('avatars/demo.png').data.publicUrl
    ).toMatch(/^data:image\/png;base64,/);

    const received: Json[] = [];
    const channel = supabase
      .channel('notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', table: 'notifications', filter: `user_id=eq.${DEMO_USER_ID}` },
        payload => received.push(payload.new)
      )
      .subscribe();
    await call('/api/orders', {
      method: 'POST',
      body: { items: [{ listingId: NASI_LEMAK_ID, quantity: 1, priceAtOrder: 14 }] },
    });
    expect(received.some(row => row.type === 'order_placed')).toBe(true);
    await supabase.removeChannel(channel);
  });

  it('projects base columns next to a relation', async () => {
    const { data } = await mockDb
      .from('listings')
      .select('*, profiles(full_name)')
      .eq('id', NASI_LEMAK_ID)
      .single();
    expect(data).toMatchObject({
      title: 'Nasi lemak ayam',
      profiles: { full_name: 'Aisha Rahman' },
    });
  });
});
