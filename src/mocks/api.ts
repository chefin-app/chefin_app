import { nextMockId, type MockRow } from '@/src/mocks/db';
import {
  DEMO_PROFILE_ID,
  DEMO_USER_ID,
  REFUND_WINDOW_MINUTES,
  malaysiaDateKey,
  mockDb,
} from '@/src/mocks/fixtures';
import { emitMockInsert } from '@/src/mocks/realtime';
import { json, readBody, type MockResponse } from '@/src/mocks/response';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const SAMPLE_DOCUMENT_URL =
  'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=800&q=80';
const SAMPLE_PHOTO_URL =
  'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80';

const notFound = (message: string): MockResponse => json({ error: message }, 404);
const badRequest = (message: string): MockResponse => json({ error: message }, 400);

const nowIso = (): string => new Date().toISOString();
const minutesFromNow = (minutes: number): string =>
  new Date(Date.now() + minutes * 60_000).toISOString();
const num = (value: unknown, fallback = 0): number => {
  if (value == null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const text = (value: unknown): string | null => (value == null ? null : String(value));
const shortId = (value: unknown): string =>
  String(value ?? '')
    .slice(0, 8)
    .toUpperCase();
const round1 = (value: number): number => Math.round(value * 10) / 10;
const round2 = (value: number): number => Math.round(value * 100) / 100;
const newest =
  (key = 'created_at') =>
  (left: MockRow, right: MockRow): number =>
    String(right[key] ?? '').localeCompare(String(left[key] ?? ''));
const rows = (table: string): MockRow[] => mockDb.rows(table);
const list = (value: unknown): MockRow[] => (Array.isArray(value) ? (value as MockRow[]) : []);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const todayKey = (): string => malaysiaDateKey(0);
const averageOf = (values: number[]): number | null =>
  values.length ? round1(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
const sum = (values: number[]): number => round2(values.reduce((total, value) => total + value, 0));

const pageOf = <T>(
  items: T[],
  url: URL,
  totalKey: 'total' | 'totalItems' = 'total'
): { items: T[]; pagination: Record<string, number> } => {
  const page = Math.max(1, num(url.searchParams.get('page'), 1));
  const pageSize = Math.max(1, num(url.searchParams.get('pageSize'), 25));
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, totalPages);
  return {
    items: items.slice((current - 1) * pageSize, current * pageSize),
    pagination: { page: current, pageSize, [totalKey]: items.length, totalPages },
  };
};

const matchesSearch = (url: URL, ...values: unknown[]): boolean => {
  const query = (url.searchParams.get('search') ?? '').trim().toLowerCase();
  if (!query) return true;
  return values.some(value =>
    String(value ?? '')
      .toLowerCase()
      .includes(query)
  );
};

const sortByDate = <T extends { createdAt: string }>(items: T[], url: URL): T[] => {
  const oldest = url.searchParams.get('sort') === 'oldest';
  return [...items].sort((left, right) =>
    oldest
      ? left.createdAt.localeCompare(right.createdAt)
      : right.createdAt.localeCompare(left.createdAt)
  );
};

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

const profileById = (id: unknown): MockRow | undefined =>
  rows('profiles').find(profile => profile.id === id);
const profileByUserId = (userId: unknown): MockRow | undefined =>
  rows('profiles').find(profile => profile.user_id === userId);
const listingById = (id: unknown): MockRow | undefined =>
  rows('listings').find(listing => listing.id === id);
const orderById = (id: unknown): MockRow | undefined =>
  rows('orders').find(order => order.id === id);
const cookOfListing = (listing?: MockRow): MockRow | undefined =>
  listing ? profileById(listing.cook_id) : undefined;
const cookOfOrder = (order: MockRow): MockRow | undefined =>
  cookOfListing(listingById(order.listing_id));
const customerOfOrder = (order: MockRow): MockRow | undefined => profileById(order.customer_id);
const demoOrdersAsCustomer = (order: MockRow): boolean => order.customer_id === DEMO_PROFILE_ID;
const demoCooksOrder = (order: MockRow): boolean =>
  cookOfOrder(order)?.id === DEMO_PROFILE_ID && !demoOrdersAsCustomer(order);
const displayName = (profile?: MockRow): string =>
  text(profile?.restaurant_name) || text(profile?.full_name) || 'Home restaurant';
const personName = (profile?: MockRow): string => text(profile?.full_name) || 'Customer';
const areaAddress = (profile?: MockRow): string =>
  [profile?.address_locality, profile?.address_town, profile?.address_postcode]
    .filter(Boolean)
    .join(', ');
const fullAddress = (profile?: MockRow): string =>
  [
    profile?.address_street,
    profile?.address_locality,
    profile?.address_postcode,
    profile?.address_town,
    profile?.address_country,
  ]
    .filter(Boolean)
    .join(', ');
const emailFor = (profile?: MockRow): string =>
  `${String(profile?.full_name ?? 'demo')
    .split(' ')[0]
    .toLowerCase()}@chefin.app`;
const rolesFor = (userId: unknown): string[] =>
  rows('user_roles')
    .filter(role => role.user_id === userId)
    .map(role => String(role.role));
const isCookProfile = (profile: MockRow): boolean => Boolean(profile.restaurant_name);
const cookProfiles = (): MockRow[] => rows('profiles').filter(isCookProfile);
const cookDishes = (cookId: unknown): MockRow[] =>
  rows('listings').filter(listing => listing.cook_id === cookId);
const applicationFor = (userId: unknown): MockRow | undefined =>
  rows('cook_applications').find(application => application.user_id === userId);

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

const reviewsFor = (listingId: unknown): MockRow[] =>
  rows('reviews').filter(review => review.listing_id === listingId);
const reviewsForCook = (cookId: unknown): MockRow[] =>
  cookDishes(cookId).flatMap(listing => reviewsFor(listing.id));
const ratingOf = (reviews: MockRow[]): number | null =>
  averageOf(reviews.map(review => num(review.rating)));

const customerReviewScore = (review: MockRow): number =>
  round1(
    (num(review.punctuality_rating) +
      num(review.communication_rating) +
      num(review.handover_rating)) /
      3
  );

/** How other cooks rated this person as a buyer. */
const buyerSummary = (customerProfileId: unknown, limit: number) => {
  const all = rows('customer_reviews')
    .filter(review => review.customer_id === customerProfileId)
    .sort(newest());
  const written = all.filter(review => text(review.comment));
  return {
    average: averageOf(all.map(customerReviewScore)),
    count: all.length,
    writtenReviewCount: written.length,
    recentReviews: written.slice(0, limit).map(review => ({
      id: review.id,
      rating: customerReviewScore(review),
      comment: review.comment,
      createdAt: review.created_at,
    })),
  };
};

const customerReviewView = (review: MockRow) => ({
  id: review.id,
  punctuality_rating: num(review.punctuality_rating),
  communication_rating: num(review.communication_rating),
  handover_rating: num(review.handover_rating),
  tags: strings(review.tags),
  comment: text(review.comment),
  created_at: review.created_at,
});

const reviewOrderView = (order: MockRow) => {
  const listing = listingById(order.listing_id);
  const customer = customerOfOrder(order);
  return {
    id: order.id,
    status: text(order.status),
    quantity: num(order.quantity, 1),
    scheduledDate: order.scheduled_date,
    pickupTime: text(order.pickup_time),
    fulfillmentType: text(order.fulfillment_type) ?? 'pickup',
    listingTitle: text(listing?.title) ?? 'Dish',
    listingImageUrl: text(listing?.image_url),
    customerName: personName(customer),
    customerImageUrl: text(customer?.profile_image),
  };
};

// ---------------------------------------------------------------------------
// Menu option groups
// ---------------------------------------------------------------------------

const groupById = (id: unknown): MockRow | undefined =>
  rows('menu_option_groups').find(group => group.id === id);
const groupIsLive = (group: MockRow): boolean => !group.archived_at && group.is_active !== false;
const optionsOfGroup = (groupId: unknown): MockRow[] =>
  rows('menu_options')
    .filter(option => option.group_id === groupId && !option.archived_at)
    .sort((left, right) => num(left.sort_order) - num(right.sort_order));

const optionChoice = (option: MockRow) => ({
  id: option.id,
  name: option.name,
  priceDelta: num(option.price_delta),
  isAvailable: option.is_available !== false,
  availabilityStatus:
    text(option.availability_status) ?? (option.is_available === false ? 'indefinite' : 'in_stock'),
  sortOrder: option.sort_order,
});

const optionGroupsFor = (listingId: unknown) =>
  rows('listing_option_groups')
    .filter(link => link.listing_id === listingId)
    .sort((left, right) => num(left.sort_order) - num(right.sort_order))
    .flatMap(link => {
      const group = groupById(link.group_id);
      if (!group || !groupIsLive(group)) return [];
      return [
        {
          id: group.id,
          name: group.name,
          selectionType: text(group.selection_type) ?? 'single',
          minSelect: num(group.min_select),
          maxSelect: num(group.max_select, 1),
          required: num(group.min_select) > 0,
          sortOrder: link.sort_order,
          options: optionsOfGroup(group.id).map(optionChoice),
        },
      ];
    });

/** Turns `{groupId, optionIds}` from checkout into the stored, named shape. */
const expandSelections = (selections: unknown): MockRow[] =>
  list(selections).flatMap(selection => {
    if (Array.isArray(selection.options)) return [selection];
    const group = groupById(selection.groupId);
    if (!group) return [];
    const ids = strings(selection.optionIds);
    const options = optionsOfGroup(group.id)
      .filter(option => ids.includes(String(option.id)))
      .map(option => ({
        optionId: option.id,
        optionName: option.name,
        priceDelta: num(option.price_delta),
      }));
    return options.length ? [{ groupId: group.id, groupName: group.name, options }] : [];
  });

const surchargeOf = (expanded: MockRow[]): number =>
  expanded.reduce(
    (total, group) =>
      total + list(group.options).reduce((inner, option) => inner + num(option.priceDelta), 0),
    0
  );

const flattenSelections = (selections: unknown) =>
  list(selections).flatMap(group =>
    list(group.options).map(option => ({
      groupId: String(group.groupId ?? ''),
      groupName: String(group.groupName ?? ''),
      optionId: String(option.optionId ?? ''),
      optionName: String(option.optionName ?? ''),
      priceDelta: num(option.priceDelta),
    }))
  );

const groupView = (group: MockRow) => ({
  ...group,
  menu_options: optionsOfGroup(group.id).map(option => ({
    id: option.id,
    name: option.name,
    price_delta: num(option.price_delta),
    is_available: option.is_available !== false,
    availability_status: text(option.availability_status) ?? 'in_stock',
    sort_order: option.sort_order,
  })),
  listing_option_groups: rows('listing_option_groups')
    .filter(link => link.group_id === group.id)
    .map(link => ({ listing_id: link.listing_id, sort_order: link.sort_order })),
});

const saveOptionGroup = (body: MockRow, existingId?: string): MockRow => {
  const existing = existingId ? groupById(existingId) : undefined;
  const group: MockRow = existing ?? {
    id: nextMockId(),
    cook_id: DEMO_PROFILE_ID,
    archived_at: null,
    created_at: nowIso(),
  };
  Object.assign(group, {
    name: text(body.name) ?? 'Options',
    selection_type: text(body.selectionType) ?? 'single',
    min_select: num(body.minSelect),
    max_select: num(body.maxSelect, 1),
    is_active: true,
  });
  if (!existing) rows('menu_option_groups').push(group);

  const incoming = list(body.options);
  const keep = new Set<string>();
  incoming.forEach((option, index) => {
    const current = option.id ? optionsOfGroup(group.id).find(row => row.id === option.id) : null;
    const row: MockRow = current ?? {
      id: nextMockId(),
      group_id: group.id,
      is_available: true,
      availability_status: 'in_stock',
      archived_at: null,
    };
    Object.assign(row, {
      name: text(option.name) ?? 'Option',
      price_delta: num(option.priceDelta),
      sort_order: index + 1,
    });
    if (!current) rows('menu_options').push(row);
    keep.add(String(row.id));
  });
  rows('menu_options').forEach(option => {
    if (option.group_id === group.id && !keep.has(String(option.id))) option.archived_at = nowIso();
  });

  mockDb.tables.listing_option_groups = rows('listing_option_groups').filter(
    link => link.group_id !== group.id
  );
  strings(body.listingIds).forEach((listingId, index) =>
    rows('listing_option_groups').push({
      id: nextMockId(),
      group_id: group.id,
      listing_id: listingId,
      sort_order: index + 1,
    })
  );
  return group;
};

// ---------------------------------------------------------------------------
// Availability, opening hours, and selling schedules
// ---------------------------------------------------------------------------

const settingsFor = (listingId: unknown): MockRow => {
  const table = rows('listing_availability_settings');
  let settings = table.find(row => row.listing_id === listingId);
  if (!settings) {
    settings = {
      listing_id: listingId,
      enabled: true,
      available_today: true,
      daily_stock_limit: 20,
      selling_schedule_id: null,
    };
    table.push(settings);
  }
  return settings;
};

const reservedToday = (listingId: unknown): number =>
  rows('orders')
    .filter(
      order =>
        order.listing_id === listingId &&
        order.scheduled_date === todayKey() &&
        order.status !== 'cancelled'
    )
    .reduce((total, order) => total + num(order.quantity), 0);

const dishState = (listingId: unknown) => {
  const settings = settingsFor(listingId);
  const reserved = reservedToday(listingId);
  const limit = settings.daily_stock_limit == null ? null : num(settings.daily_stock_limit);
  const remaining = limit == null ? null : Math.max(limit - reserved, 0);
  const depleted = remaining !== null && remaining <= 0;
  const enabled = settings.enabled !== false;
  const availableToday = settings.available_today !== false;
  return {
    configured: true,
    enabled,
    availableToday,
    state: !enabled ? 'unavailable' : !availableToday || depleted ? 'sold_out' : 'available',
    dailyStockLimit: limit,
    portionsReservedToday: reserved,
    remainingStockToday: remaining,
    inventoryDepleted: depleted,
    currentlyAvailable: enabled && availableToday && !depleted,
    source: settings.selling_schedule_id ? 'selling_schedule' : 'recurring',
  };
};

const availabilityRecordsFor = (listingId: unknown): MockRow[] => {
  const state = dishState(listingId);
  return rows('availability')
    .filter(record => record.listing_id === listingId)
    .map(record =>
      record.available_date === todayKey()
        ? {
            ...record,
            is_available: state.enabled && state.availableToday,
            max_orders: state.dailyStockLimit ?? 999,
            orders_taken: state.portionsReservedToday,
          }
        : { ...record, is_available: state.enabled, max_orders: state.dailyStockLimit ?? 999 }
    );
};

const availabilitySummary = (listingId: unknown) => {
  const state = dishState(listingId);
  return {
    currentlyAvailable: state.currentlyAvailable,
    remainingSlots: state.remainingStockToday ?? 99,
    source: state.source,
    constrainedBySellingSchedule: false,
  };
};

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

const openingHoursFor = (cookId: unknown) =>
  WEEKDAYS.map(isoWeekday => {
    const row = rows('restaurant_opening_hours').find(
      item => item.cook_id === cookId && num(item.iso_weekday) === isoWeekday
    );
    return {
      id: text(row?.id) ?? `${String(cookId)}-hours-${isoWeekday}`,
      isoWeekday,
      opensAt: text(row?.opens_at) ?? '08:00',
      closesAt: text(row?.closes_at) ?? '22:00',
      enabled: row ? row.enabled !== false : true,
    };
  });

const replaceOpeningHours = (cookId: unknown, windows: MockRow[]) => {
  mockDb.tables.restaurant_opening_hours = rows('restaurant_opening_hours').filter(
    row => row.cook_id !== cookId
  );
  windows.forEach(window =>
    rows('restaurant_opening_hours').push({
      id: nextMockId(),
      cook_id: cookId,
      iso_weekday: num(window.isoWeekday),
      opens_at: String(window.opensAt ?? '08:00').slice(0, 5),
      closes_at: String(window.closesAt ?? '22:00').slice(0, 5),
      enabled: window.enabled !== false,
    })
  );
  return openingHoursFor(cookId);
};

const specialHoursFor = (cookId: unknown) =>
  rows('special_hours')
    .filter(row => row.cook_id === cookId)
    .sort((left, right) => String(left.service_date).localeCompare(String(right.service_date)))
    .map(row => ({
      id: row.id,
      serviceDate: row.service_date,
      description: text(row.description),
      isClosed: row.is_closed === true,
      opensAt: text(row.opens_at),
      closesAt: text(row.closes_at),
    }));

const saveSpecialHours = (cookId: unknown, body: MockRow) => {
  const dates = strings(body.dates);
  mockDb.tables.special_hours = rows('special_hours').filter(
    row => !(row.cook_id === cookId && dates.includes(String(row.service_date)))
  );
  const windows = body.isClosed === true ? [] : list(body.windows);
  dates.forEach(date => {
    if (!windows.length) {
      rows('special_hours').push({
        id: nextMockId(),
        cook_id: cookId,
        service_date: date,
        description: text(body.description),
        is_closed: true,
        opens_at: null,
        closes_at: null,
      });
      return;
    }
    windows.forEach(window =>
      rows('special_hours').push({
        id: nextMockId(),
        cook_id: cookId,
        service_date: date,
        description: text(body.description),
        is_closed: false,
        opens_at: text(window.opensAt),
        closes_at: text(window.closesAt),
      })
    );
  });
  return specialHoursFor(cookId);
};

const scheduleView = (row: MockRow) => ({
  id: row.id,
  name: row.name,
  specificDates: row.specific_dates === true,
  startsOn: text(row.starts_on),
  endsOn: text(row.ends_on),
  windows: list(row.windows).map((window, index) => ({
    id: text(window.id) ?? `${String(row.id)}-${index}`,
    isoWeekday: num(window.isoWeekday),
    allDay: window.allDay === true,
    opensAt: text(window.opensAt),
    closesAt: text(window.closesAt),
  })),
  listingIds: rows('listing_availability_settings')
    .filter(settings => settings.selling_schedule_id === row.id)
    .map(settings => String(settings.listing_id)),
});

const schedulesFor = (cookId: unknown) =>
  rows('selling_schedules')
    .filter(row => row.cook_id === cookId)
    .map(scheduleView);

const assignSchedule = (scheduleId: string, listingIds: string[]): void => {
  rows('listing_availability_settings').forEach(settings => {
    if (
      settings.selling_schedule_id === scheduleId &&
      !listingIds.includes(String(settings.listing_id))
    ) {
      settings.selling_schedule_id = null;
    }
  });
  listingIds.forEach(listingId => {
    settingsFor(listingId).selling_schedule_id = scheduleId;
  });
};

const saveSchedule = (cookId: unknown, body: MockRow, existingId?: string) => {
  const existing = existingId
    ? rows('selling_schedules').find(row => row.id === existingId)
    : undefined;
  const row: MockRow = existing ?? { id: nextMockId(), cook_id: cookId, created_at: nowIso() };
  Object.assign(row, {
    name: text(body.name) ?? 'Selling schedule',
    specific_dates: body.specificDates === true,
    starts_on: text(body.startsOn),
    ends_on: text(body.endsOn),
    windows: list(body.windows),
  });
  if (!existing) rows('selling_schedules').push(row);
  assignSchedule(String(row.id), strings(body.listingIds));
  return scheduleView(row);
};

const cookMenu = () => ({
  date: todayKey(),
  openingHours: openingHoursFor(DEMO_PROFILE_ID),
  specialHours: specialHoursFor(DEMO_PROFILE_ID),
  sellingSchedules: schedulesFor(DEMO_PROFILE_ID),
  dishes: cookDishes(DEMO_PROFILE_ID).map(listing => {
    const availability = dishState(listing.id);
    return {
      id: listing.id,
      listingId: listing.id,
      title: listing.title,
      price: num(listing.price),
      imageUrl: listing.image_url,
      status: listing.status,
      menuCategory: listing.menu_category,
      isActive: listing.is_active,
      sellingScheduleId: settingsFor(listing.id).selling_schedule_id ?? null,
      ...availability,
      availability,
    };
  }),
});

// ---------------------------------------------------------------------------
// Orders, payments, pickup handoff
// ---------------------------------------------------------------------------

const pushNotification = (row: MockRow): MockRow => {
  const notification: MockRow = { id: nextMockId(), read: false, created_at: nowIso(), ...row };
  rows('notifications').unshift(notification);
  emitMockInsert('notifications', notification);
  return notification;
};

const paymentRowFor = (orderId: unknown): MockRow | undefined =>
  rows('direct_payments').find(payment => payment.order_id === orderId);

const ensurePayment = (order: MockRow): MockRow => {
  let payment = paymentRowFor(order.id);
  if (!payment) {
    const completed = order.status === 'completed';
    payment = {
      order_id: order.id,
      method: 'pay_on_collection',
      state: completed ? 'confirmed' : 'due_on_collection',
      amount: num(order.total_price),
      recipient_name: personName(cookOfOrder(order)),
      qr_image: null,
      reference: null,
      accepted_at: order.status === 'pending' ? null : order.created_at,
      deadline: null,
      confirmed_at: completed ? (order.completed_at ?? nowIso()) : null,
    };
    rows('direct_payments').push(payment);
  }
  return payment;
};

const refundFor = (orderId: unknown): MockRow | undefined =>
  rows('refund_requests').find(request => request.order_id === orderId);

const paymentView = (orderId: string) => {
  const order = orderById(orderId);
  if (!order) return null;
  const payment = ensurePayment(order);
  const refund = refundFor(orderId);
  return {
    method: payment.method,
    state: payment.state,
    amount: num(payment.amount),
    recipientName: payment.recipient_name,
    qrImage: payment.qr_image ?? null,
    reference: payment.reference ?? null,
    acceptedAt: payment.accepted_at ?? null,
    deadline: payment.deadline ?? null,
    confirmedAt: payment.confirmed_at ?? null,
    isCook: demoCooksOrder(order),
    closed: order.status === 'cancelled' || order.status === 'completed',
    allReady: order.status === 'ready' || order.status === 'completed',
    delivery: order.fulfillment_type === 'delivery',
    refund: refund
      ? {
          status: refund.status,
          decision_note: refund.decision_note ?? null,
          gateway_refund_reference: null,
        }
      : null,
  };
};

const acceptPayment = (order: MockRow): void => {
  const payment = ensurePayment(order);
  if (payment.accepted_at) return;
  payment.accepted_at = nowIso();
  if (payment.method === 'pay_on_collection') {
    payment.state = 'due_on_collection';
  } else {
    payment.state = 'awaiting_payment';
    payment.deadline = minutesFromNow(10);
  }
};

const confirmPayment = (order: MockRow): void => {
  const payment = ensurePayment(order);
  if (payment.state === 'confirmed') return;
  payment.state = 'confirmed';
  payment.confirmed_at = nowIso();
  order.payment_status = 'paid';
};

const handoffFor = (orderId: unknown): MockRow => {
  let handoff = rows('pickup_handoffs').find(row => row.order_id === orderId);
  if (!handoff) {
    handoff = {
      order_id: orderId,
      code: '4829',
      can_regenerate: true,
      verified_at: null,
      created_at: nowIso(),
    };
    rows('pickup_handoffs').push(handoff);
  }
  return handoff;
};

const randomCode = (): string => String(1000 + Math.floor(Math.random() * 9000));

const completeOrder = (order: MockRow, via: string): void => {
  if (order.status === 'completed') return;
  order.status = 'completed';
  order.completed_at = nowIso();
  confirmPayment(order);
  const handoff = rows('pickup_handoffs').find(row => row.order_id === order.id);
  if (handoff) handoff.verified_at = nowIso();
  const customer = customerOfOrder(order);
  const listing = listingById(order.listing_id);
  if (customer?.user_id) {
    pushNotification({
      user_id: customer.user_id,
      recipient_role: 'customer',
      type: 'review_request',
      title: 'How was your order?',
      body: `Rate your ${String(listing?.title ?? 'dish')} from ${displayName(cookOfOrder(order))}.`,
      data: { order_id: order.id, orderId: order.id, via },
    });
  }
};

const cancelOrder = (order: MockRow, by: string, reason: string | null): void => {
  if (order.status === 'cancelled') return;
  order.status = 'cancelled';
  order.cancelled_by = by;
  order.cancellation_reason = reason;
  order.cancelled_at = nowIso();
  const customer = customerOfOrder(order);
  const listing = listingById(order.listing_id);
  if (customer?.user_id && by !== 'customer') {
    pushNotification({
      user_id: customer.user_id,
      recipient_role: 'customer',
      type: 'order_cancelled',
      title: 'Order cancelled',
      body: `${displayName(cookOfOrder(order))} cancelled your ${String(listing?.title ?? 'order')}.${
        reason ? ` Reason: ${reason}` : ''
      }`,
      data: { order_id: order.id, orderId: order.id },
    });
  }
};

const placeOrder = (body: MockRow): MockRow[] => {
  const checkoutId = nextMockId();
  const delivery = body.fulfillmentType === 'delivery';
  const jobIds = strings(body.deliveryJobIds);
  return list(body.items).map((item, index) => {
    const listing = listingById(item.listingId);
    const cook = cookOfListing(listing);
    const quantity = Math.max(1, num(item.quantity, 1));
    const selected = expandSelections(item.selectedOptions);
    const unitPrice =
      item.priceAtOrder != null
        ? num(item.priceAtOrder)
        : num(listing?.price) + surchargeOf(selected);
    const order: MockRow = {
      id: nextMockId(),
      checkout_id: checkoutId,
      customer_id: DEMO_PROFILE_ID,
      listing_id: listing?.id ?? item.listingId,
      quantity,
      total_price: round2(unitPrice * quantity),
      scheduled_date: text(item.pickupDate) ?? todayKey(),
      pickup_time: item.pickupTime ?? null,
      pickup_window_end: item.pickupWindowEnd ?? null,
      customer_note: text(item.customerNote),
      selected_options: selected,
      fulfillment_type: delivery ? 'delivery' : 'pickup',
      status: 'pending',
      payment_status: 'pending',
      cancelled_by: null,
      cancellation_reason: null,
      cancelled_at: null,
      completed_at: null,
      proof_of_prep_url: null,
      delivery_job_id: null,
      created_at: nowIso(),
    };
    if (delivery) {
      const job: MockRow = {
        id: jobIds[index] ?? nextMockId(),
        checkout_id: checkoutId,
        order_id: order.id,
        cook_id: cook?.id ?? null,
        provider: 'lalamove',
        provider_order_id: null,
        provider_status: null,
        status: 'pending_booking',
        quoted_fee: 8,
        free_delivery_applied: false,
        distance_meters: 4200,
        scheduled_at: order.pickup_time,
        driver_name: null,
        driver_phone: null,
        driver_plate_number: null,
        share_link: null,
        proof_of_delivery_url: null,
        preparation_ready_at: null,
        estimated_arrival_start: minutesFromNow(45),
        estimated_arrival_end: minutesFromNow(70),
        booked_at: null,
        picked_up_at: null,
        delivered_at: null,
        cancelled_at: null,
        created_at: nowIso(),
      };
      rows('delivery_jobs').push(job);
      order.delivery_job_id = job.id;
    }
    rows('orders').unshift(order);
    const settings = rows('cook_payment_settings').find(row => row.cook_id === cook?.id);
    rows('direct_payments').unshift({
      order_id: order.id,
      method: body.paymentMethod ?? 'cook_qr',
      state:
        body.paymentMethod === 'pay_on_collection' ? 'due_on_collection' : 'awaiting_acceptance',
      amount: order.total_price,
      recipient_name: text(settings?.recipient_name) ?? personName(cook),
      qr_image: settings?.qr_image ?? null,
      reference: null,
      accepted_at: null,
      deadline: null,
      confirmed_at: null,
    });
    pushNotification({
      user_id: DEMO_USER_ID,
      recipient_role: 'customer',
      type: 'order_placed',
      title: 'Order placed',
      body: `Your order for ${String(listing?.title ?? 'a dish')} is waiting for the cook.`,
      data: { orderId: order.id, order_id: order.id },
    });
    if (cook?.id === DEMO_PROFILE_ID) {
      pushNotification({
        user_id: DEMO_USER_ID,
        recipient_role: 'cook',
        type: 'new_order',
        title: 'New order',
        body: `A customer ordered ${quantity}× ${String(listing?.title ?? 'a dish')}.`,
        data: { orderId: order.id, order_id: order.id },
      });
    }
    return order;
  });
};

const deliveryJobOf = (order: MockRow): MockRow | undefined =>
  rows('delivery_jobs').find(job => job.id === order.delivery_job_id);

const bookDelivery = (order: MockRow): MockRow | undefined => {
  const job = deliveryJobOf(order);
  if (!job) return undefined;
  Object.assign(job, {
    status: 'booked',
    provider_order_id: `LM-${shortId(job.id)}`,
    provider_status: 'ASSIGNING_DRIVER',
    booked_at: nowIso(),
    driver_name: 'Farid Zulkifli',
    driver_phone: '+60167778888',
    driver_plate_number: 'WXY 4521',
    share_link: 'https://share.lalamove.com/?MY-sample',
    preparation_ready_at: nowIso(),
  });
  return job;
};

const refundPolicy = (order: MockRow) => {
  const completedAt = order.completed_at ? new Date(String(order.completed_at)).getTime() : null;
  const deadline = completedAt ? new Date(completedAt + REFUND_WINDOW_MINUTES * 60_000) : null;
  return {
    directPayment: true,
    windowMinutes: REFUND_WINDOW_MINUTES,
    deadline: deadline ? deadline.toISOString() : null,
    eligible: order.status === 'completed' && Boolean(deadline && deadline.getTime() > Date.now()),
    photoRequired: false,
  };
};

const refundView = (request?: MockRow) =>
  request
    ? {
        id: request.id,
        reason_code: request.reason_code,
        status: request.status,
        decision_note: request.decision_note ?? null,
        created_at: request.created_at,
      }
    : null;

const managedRefund = (request: MockRow) => {
  const order = orderById(request.order_id);
  return {
    id: request.id,
    transaction_id: request.order_id,
    checkout_id: order?.checkout_id ?? request.order_id,
    representative_order_id: request.order_id,
    customer_id: order?.customer_id ?? DEMO_PROFILE_ID,
    requested_by: order?.customer_id ?? DEMO_PROFILE_ID,
    source: 'customer',
    reason_code: request.reason_code,
    reason_details: request.reason_details ?? '',
    evidence_paths: request.evidence_url ? [request.evidence_url] : [],
    requested_amount: num(order?.total_price),
    eligibility_deadline: order ? refundPolicy(order).deadline : null,
    status: request.status,
    decision_note: request.decision_note ?? null,
    gateway_refund_reference: null,
    reviewed_by: request.reviewed_by ?? null,
    reviewed_at: request.reviewed_at ?? null,
    completed_at: request.completed_at ?? null,
    created_at: request.created_at,
    updated_at: request.updated_at ?? request.created_at,
  };
};

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

const discoveryRow = (listing: MockRow, distanceLabel = '1–3 km away') => {
  const cookListings = cookDishes(listing.cook_id);
  const cookReviews = cookListings.flatMap(item => reviewsFor(item.id));
  return {
    ...listing,
    profiles: profileById(listing.cook_id) ?? null,
    reviews: reviewsFor(listing.id).map(review => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
    })),
    restaurant_reviews: cookReviews.map(review => ({ rating: review.rating })),
    restaurant_listing_ids: cookListings.map(item => item.id),
    distance_label: distanceLabel,
  };
};

const DISTANCE_LABELS = ['Less than 1 km away', '1–3 km away', '3–5 km away', '5–10 km away'];

const visibleListings = (query?: string, cuisine?: string): MockRow[] => {
  const normalizedQuery = query?.trim().toLowerCase() ?? '';
  const normalizedCuisine = cuisine?.trim().toLowerCase() ?? '';
  return rows('listings')
    .filter(listing => listing.status === 'approved' && listing.is_active === true)
    .filter(listing => {
      if (!normalizedCuisine || normalizedCuisine === 'all') return true;
      return String(listing.cuisine ?? '').toLowerCase() === normalizedCuisine;
    })
    .filter(listing => {
      if (!normalizedQuery) return true;
      const profile = profileById(listing.cook_id);
      return [
        listing.title,
        listing.description,
        listing.cuisine,
        profile?.full_name,
        profile?.restaurant_name,
      ].some(value =>
        String(value ?? '')
          .toLowerCase()
          .includes(normalizedQuery)
      );
    })
    .map((listing, index) => discoveryRow(listing, DISTANCE_LABELS[index % 4]));
};

const restaurantPayload = (id: string) => {
  const profile = profileById(id);
  if (!profile) return null;
  const listings = cookDishes(id)
    .filter(listing => listing.status === 'approved' && listing.is_active)
    .map(listing => ({
      ...listing,
      reviews: reviewsFor(listing.id).map(review => ({
        listing_id: listing.id,
        rating: review.rating,
      })),
      option_groups: optionGroupsFor(listing.id),
      availability: {
        records: availabilityRecordsFor(listing.id),
        ...availabilitySummary(listing.id),
      },
    }));
  return {
    profile: {
      id: profile.id,
      full_name: profile.full_name,
      restaurant_name: profile.restaurant_name,
      profile_image: profile.profile_image,
      bio: profile.bio,
      is_verified: profile.is_verified,
      free_delivery_threshold: profile.free_delivery_threshold,
    },
    listings,
    storeStatus: profile.store_status ?? 'open',
    busyPrepMinutes: profile.store_status === 'busy' ? profile.store_busy_prep_minutes : null,
    pausedUntil: profile.store_status === 'paused' ? profile.store_paused_until : null,
  };
};

const restaurantProfilePayload = (id: string) => {
  const profile = profileById(id);
  if (!profile) return null;
  const listings = cookDishes(profile.id);
  const documents = rows('verification_documents').filter(
    document => document.user_id === profile.user_id && document.status === 'approved'
  );
  const hasDocument = (type: string) => documents.some(document => document.doc_type === type);
  return {
    profile: {
      id: profile.id,
      full_name: profile.full_name,
      restaurant_name: profile.restaurant_name,
      profile_image: profile.profile_image,
      bio: profile.bio,
      is_verified: profile.is_verified,
    },
    areaAddress: areaAddress(profile),
    openingHours: openingHoursFor(profile.id),
    achievements: {
      foodSafetyLicense: profile.has_food_safety_license === true,
      foodHandlerCertificate: hasDocument('food_handler_certificate'),
      fosimRegistration: hasDocument('fosim_registration'),
      typhoidVaccination: hasDocument('typhoid_vaccination'),
    },
    cuisines: [...new Set(listings.map(listing => listing.cuisine).filter(Boolean))],
    topPicks: listings.slice(0, 6).map(listing => {
      const reviews = reviewsFor(listing.id);
      return {
        id: listing.id,
        title: listing.title,
        price: listing.price,
        image_url: listing.image_url,
        cuisine: listing.cuisine,
        orderCount: rows('orders').filter(
          order => order.listing_id === listing.id && order.status !== 'cancelled'
        ).length,
        avgRating: ratingOf(reviews),
        reviewCount: reviews.length,
        badge: reviews.length ? 'Top rated' : null,
      };
    }),
    reviews: listings
      .flatMap(listing =>
        reviewsFor(listing.id).map(review => ({
          id: review.id,
          rating: review.rating,
          comment: review.comment,
          created_at: review.created_at,
          dishTitle: listing.title,
          reviewerName: personName(profileById(review.customer_id)),
        }))
      )
      .sort(newest()),
    distanceLabel: '1–3 km',
  };
};

const cookPerformance = () => {
  const profile = profileById(DEMO_PROFILE_ID);
  const cookOrders = rows('orders').filter(order => cookOfOrder(order)?.id === DEMO_PROFILE_ID);
  const completed = cookOrders.filter(order => order.status === 'completed');
  const cancelled = cookOrders.filter(order => order.status === 'cancelled');
  const earned = sum(completed.map(order => num(order.total_price)));
  const reviews = reviewsForCook(DEMO_PROFILE_ID);
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = completed.filter(
    order => new Date(String(order.completed_at ?? order.created_at)).getTime() >= since
  );
  const decided = completed.length + cancelled.length;
  return {
    profile: {
      fullName: profile?.full_name ?? null,
      restaurantName: profile?.restaurant_name ?? null,
      imageUrl: profile?.profile_image ?? null,
    },
    performance: {
      totalEarned: earned,
      grossFoodEarnings: earned,
      deliveryChargesCovered: 0,
      ordersFulfilled: completed.length,
      averageRating: ratingOf(reviews),
      ratingCount: reviews.length,
      completionRate: decided ? Math.round((completed.length / decided) * 100) : 100,
      averageEarningsPerOrder: completed.length ? round2(earned / completed.length) : 0,
      last30DaysEarned: sum(recent.map(order => num(order.total_price))),
      last30DaysOrders: recent.length,
    },
  };
};

const deliveryQuote = (body: MockRow) => {
  const baskets = new Map<string, { cook: MockRow; subtotal: number }>();
  list(body.items).forEach(item => {
    const listing = listingById(item.listingId);
    const cook = cookOfListing(listing);
    if (!cook) return;
    const entry = baskets.get(String(cook.id)) ?? { cook, subtotal: 0 };
    entry.subtotal +=
      num(item.priceAtOrder ?? item.price ?? listing?.price) * Math.max(1, num(item.quantity, 1));
    baskets.set(String(cook.id), entry);
  });
  if (!baskets.size) {
    const cook = profileById(DEMO_PROFILE_ID);
    if (cook) baskets.set(String(cook.id), { cook, subtotal: 14 });
  }
  const expiresAt = minutesFromNow(10);
  const quotes = [...baskets.values()].map(({ cook, subtotal }, index) => {
    const free =
      cook.free_delivery_threshold != null && subtotal >= num(cook.free_delivery_threshold);
    return {
      jobId: `99999999-9999-4999-8999-99999999999${index}`,
      cookId: cook.id,
      cookName: displayName(cook),
      subtotal: round2(subtotal),
      quotedFee: 8,
      customerFee: free ? 0 : 8,
      freeDeliveryApplied: free,
      expiresAt,
      estimatedArrivalStart: minutesFromNow(45),
      estimatedArrivalEnd: minutesFromNow(70),
    };
  });
  return {
    quotes,
    totalCustomerFee: sum(quotes.map(quote => quote.customerFee)),
    expiresAt,
  };
};

const demoAuthSession = () => ({
  access_token: 'mock-access-token',
  refresh_token: 'mock-refresh-token',
  token_type: 'bearer',
  user: { id: DEMO_USER_ID, email: 'aisha@chefin.app', phone: '+60123456789' },
});

// ---------------------------------------------------------------------------
// Admin views
// ---------------------------------------------------------------------------

type AdminOrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'attention';

const adminOrderStatus = (order: MockRow): AdminOrderStatus => {
  const status = String(order.status);
  if (status === 'confirmed') return 'preparing';
  if (['pending', 'ready', 'completed', 'cancelled'].includes(status)) {
    return status as AdminOrderStatus;
  }
  return 'attention';
};

const disputesFor = (orderId: unknown): MockRow[] =>
  rows('order_disputes').filter(dispute => dispute.representative_order_id === orderId);
const openDisputesFor = (orderId: unknown): MockRow[] =>
  disputesFor(orderId).filter(dispute => ['open', 'reviewing'].includes(String(dispute.status)));

const disputeView = (dispute: MockRow) => ({
  id: dispute.id,
  checkout_id: dispute.checkout_id,
  representative_order_id: dispute.representative_order_id,
  complainant_type: dispute.complainant_type ?? 'customer',
  reason: dispute.reason,
  details: dispute.details ?? '',
  evidence_urls: strings(dispute.evidence_urls),
  status: dispute.status,
  resolution: dispute.resolution ?? null,
  resolution_note: dispute.resolution_note ?? null,
  resolved_at: dispute.resolved_at ?? null,
  created_at: dispute.created_at,
  updated_at: dispute.updated_at ?? dispute.created_at,
});

const managedOrderItem = (order: MockRow) => {
  const listing = listingById(order.listing_id);
  const customer = customerOfOrder(order);
  const cook = cookOfOrder(order);
  const refund = refundFor(order.id);
  const disputes = openDisputesFor(order.id);
  return {
    checkoutId: String(order.checkout_id ?? order.id),
    representativeOrderId: String(order.id),
    displayId: shortId(order.id),
    customerName: personName(customer),
    customerAvatarUrl: text(customer?.profile_image),
    cookName: displayName(cook),
    cookAvatarUrl: text(cook?.profile_image),
    items: [
      {
        id: String(order.id),
        title: String(listing?.title ?? 'Dish'),
        quantity: num(order.quantity, 1),
      },
    ],
    orderValue: num(order.total_price),
    fulfillmentType: String(order.fulfillment_type ?? 'pickup'),
    status: adminOrderStatus(order),
    hasOpenDispute: disputes.length > 0,
    openAlertCount: 0,
    alertSeverity: null,
    openDisputeCount: disputes.length,
    paymentStatus: String(order.payment_status ?? 'pending'),
    refundStatus: refund ? String(refund.status) : 'none',
    pickupTime: text(order.pickup_time),
    createdAt: String(order.created_at),
    canCancel: !['completed', 'cancelled'].includes(String(order.status)),
    canComplete: ['confirmed', 'ready'].includes(String(order.status)),
  };
};

const deliveryView = (order: MockRow) => {
  const job = deliveryJobOf(order);
  if (!job) return null;
  return {
    id: job.id,
    provider: job.provider ?? 'lalamove',
    providerOrderId: job.provider_order_id ?? null,
    providerStatus: job.provider_status ?? null,
    status: job.status,
    quotedFee: num(job.quoted_fee),
    freeDeliveryApplied: job.free_delivery_applied === true,
    distanceMeters: job.distance_meters ?? null,
    scheduledAt: job.scheduled_at ?? job.created_at,
    driverName: job.driver_name ?? null,
    driverPlateNumber: job.driver_plate_number ?? null,
    shareLink: job.share_link ?? null,
    proofOfDeliveryUrl: job.proof_of_delivery_url ?? null,
    bookedAt: job.booked_at ?? null,
    pickedUpAt: job.picked_up_at ?? null,
    deliveredAt: job.delivered_at ?? null,
    cancelledAt: job.cancelled_at ?? null,
    estimatedArrivalStart: job.estimated_arrival_start ?? null,
    estimatedArrivalEnd: job.estimated_arrival_end ?? null,
  };
};

const managedOrderDetails = (order: MockRow) => {
  const listing = listingById(order.listing_id);
  const customer = customerOfOrder(order);
  const cook = cookOfOrder(order);
  const delivery = order.fulfillment_type === 'delivery';
  return {
    ...managedOrderItem(order),
    customer: {
      profileId: String(customer?.id ?? ''),
      userId: String(customer?.user_id ?? ''),
      name: personName(customer),
      avatarUrl: text(customer?.profile_image),
      phoneNumber: text(customer?.phone_number),
    },
    cook: {
      profileId: String(cook?.id ?? ''),
      userId: String(cook?.user_id ?? ''),
      name: personName(cook),
      restaurantName: text(cook?.restaurant_name),
      avatarUrl: text(cook?.profile_image),
      phoneNumber: text(cook?.phone_number),
    },
    lines: [
      {
        id: String(order.id),
        listingId: String(order.listing_id),
        title: String(listing?.title ?? 'Dish'),
        imageUrl: text(listing?.image_url),
        quantity: num(order.quantity, 1),
        totalPrice: num(order.total_price),
        selectedOptions: flattenSelections(order.selected_options),
        customerNote: text(order.customer_note),
        status: String(order.status),
        proofOfPreparationUrl: text(order.proof_of_prep_url),
      },
    ],
    foodSubtotal: num(order.total_price),
    deliveryFee: delivery ? 8 : 0,
    cookDeliveryCharge: 0,
    scheduledDate: String(order.scheduled_date ?? todayKey()),
    pickupWindowEnd: text(order.pickup_window_end),
    cancelledBy: text(order.cancelled_by),
    cancelledAt: text(order.cancelled_at),
    cancellationReason: text(order.cancellation_reason),
    completedAt: text(order.completed_at),
    refundRequiredAt: null,
    refundNote: null,
    contact: {
      revealed: false,
      pickupAddress: fullAddress(cook) || null,
      deliveryAddress: delivery ? fullAddress(customer) || null : null,
      driverPhone: null,
    },
    delivery: deliveryView(order),
    disputes: disputesFor(order.id).map(disputeView),
    alerts: [],
  };
};

type OrderHistoryEntry = {
  id: string;
  actor_user_id: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
};

const orderHistory = (order: MockRow): OrderHistoryEntry[] => {
  const customer = customerOfOrder(order);
  const cook = cookOfOrder(order);
  const history: OrderHistoryEntry[] = [
    {
      id: `${String(order.id)}-placed`,
      actor_user_id: String(customer?.user_id ?? ''),
      action: 'order_placed',
      details: { fulfillmentType: order.fulfillment_type },
      created_at: String(order.created_at),
    },
  ];
  if (order.status !== 'pending') {
    history.push({
      id: `${String(order.id)}-accepted`,
      actor_user_id: String(cook?.user_id ?? ''),
      action: 'order_accepted',
      details: {},
      created_at: String(paymentRowFor(order.id)?.accepted_at ?? order.created_at),
    });
  }
  if (order.completed_at) {
    history.push({
      id: `${String(order.id)}-completed`,
      actor_user_id: String(cook?.user_id ?? ''),
      action: 'order_completed',
      details: {},
      created_at: String(order.completed_at),
    });
  }
  if (order.cancelled_at) {
    history.push({
      id: `${String(order.id)}-cancelled`,
      actor_user_id: String(cook?.user_id ?? ''),
      action: 'order_cancelled',
      details: { reason: order.cancellation_reason },
      created_at: String(order.cancelled_at),
    });
  }
  return history;
};

const reportsAgainst = (profile: MockRow): MockRow[] =>
  rows('reports').filter(
    report =>
      (report.target_type === 'restaurant' && report.target_id === profile.id) ||
      (report.target_type === 'listing' && listingById(report.target_id)?.cook_id === profile.id)
  );
const reportsBy = (profile: MockRow): MockRow[] =>
  rows('reports').filter(report => report.reporter_id === profile.id);
const reportSummary = (report: MockRow) => ({
  id: report.id,
  target_type: report.target_type,
  target_label: report.target_label,
  reason: report.reason,
  details: report.details ?? null,
  status: report.status,
  created_at: report.created_at,
});

const pendingVerification = (profile: MockRow): boolean =>
  applicationFor(profile.user_id)?.status === 'pending' ||
  rows('verification_documents').some(
    document => document.user_id === profile.user_id && document.status === 'pending'
  );

const primaryRoleOf = (roles: string[]): 'Admin' | 'Cook' | 'Customer' =>
  roles.includes('admin') ? 'Admin' : roles.includes('cook') ? 'Cook' : 'Customer';

const managedUser = (profile: MockRow) => {
  const stored = rolesFor(profile.user_id);
  const roles = stored.length ? stored : [isCookProfile(profile) ? 'cook' : 'customer'];
  return {
    userId: String(profile.user_id),
    profileId: String(profile.id),
    displayId: shortId(profile.id),
    name: personName(profile),
    email: emailFor(profile),
    phone: text(profile.phone_number),
    avatarUrl: text(profile.profile_image),
    roles,
    primaryRole: primaryRoleOf(roles),
    verified: profile.is_verified === true,
    joinedAt: String(profile.created_at),
    lastSignInAt: text(profile.updated_at ?? profile.created_at),
    status: (text(profile.account_status) ?? 'active') as 'active' | 'suspended' | 'deactivated',
    suspensionEndsAt: text(profile.suspension_ends_at),
    reportCount: reportsAgainst(profile).length,
    reportsSubmitted: reportsBy(profile).length,
    pendingVerification: pendingVerification(profile),
  };
};

const verificationDocumentsFor = (userId: unknown) =>
  rows('verification_documents')
    .filter(document => document.user_id === userId)
    .map(document => ({
      id: document.id,
      doc_type: document.doc_type,
      status: document.status,
      reviewer_note: document.reviewer_note ?? null,
      submitted_at: document.submitted_at ?? document.created_at ?? nowIso(),
      reviewed_at: document.reviewed_at ?? null,
    }));

const managedUserDetails = (profile: MockRow) => {
  const orders = rows('orders').filter(order => order.customer_id === profile.id);
  return {
    user: {
      ...managedUser(profile),
      profileId: String(profile.id),
      restaurantName: text(profile.restaurant_name),
      verificationTier: num(profile.verification_tier),
      updatedAt: text(profile.updated_at),
      suspensionReason: text(profile.suspension_reason),
      suspendedAt: null,
      deactivatedAt: null,
      deactivationReason: null,
    },
    summary: {
      ordersPlaced: orders.length,
      recordedSpend: sum(
        orders.filter(order => order.status !== 'cancelled').map(order => num(order.total_price))
      ),
      reviewsSubmitted: rows('reviews').filter(review => review.customer_id === profile.id).length,
      reportsSubmitted: reportsBy(profile).length,
      reportsAgainst: reportsAgainst(profile).length,
    },
    reportsSubmitted: reportsBy(profile).map(reportSummary),
    reportsAgainst: reportsAgainst(profile).map(reportSummary),
    verificationDocuments: verificationDocumentsFor(profile.user_id),
    activity: [],
  };
};

const managedCook = (profile: MockRow) => {
  const application = applicationFor(profile.user_id);
  const applicationStatus = String(application?.status ?? 'approved');
  return {
    userId: String(profile.user_id),
    profileId: String(profile.id),
    displayId: shortId(profile.id),
    name: personName(profile),
    restaurantName: text(profile.restaurant_name),
    email: emailFor(profile),
    avatarUrl: text(profile.profile_image),
    address: areaAddress(profile),
    joinedAt: String(profile.created_at),
    accountStatus: (text(profile.account_status) ?? 'active') as
      | 'active'
      | 'suspended'
      | 'deactivated',
    applicationStatus,
    identityStatus: String(application?.identity_status ?? 'approved'),
    complianceStatus: String(application?.compliance_status ?? 'approved'),
    reverificationDueAt: text(application?.reverification_due_at),
    eligibleToSell: applicationStatus === 'approved' && profile.account_status !== 'suspended',
    verified: profile.is_verified === true,
    dishCount: cookDishes(profile.id).length,
  };
};

const managedCookDetails = (profile: MockRow) => {
  const application = applicationFor(profile.user_id);
  const completed = rows('orders').filter(
    order => cookOfOrder(order)?.id === profile.id && order.status === 'completed'
  );
  const reviews = reviewsForCook(profile.id);
  return {
    cook: {
      userId: String(profile.user_id),
      profileId: String(profile.id),
      displayId: shortId(profile.id),
      name: personName(profile),
      restaurantName: text(profile.restaurant_name),
      email: emailFor(profile),
      phone: text(profile.phone_number),
      avatarUrl: text(profile.profile_image),
      bio: text(profile.bio),
      address: fullAddress(profile),
      joinedAt: String(profile.created_at),
      lastSignInAt: text(profile.updated_at ?? profile.created_at),
      accountStatus: text(profile.account_status) ?? 'active',
      verified: profile.is_verified === true,
      verificationTier: num(profile.verification_tier),
      hostingType: text(profile.hosting_type),
    },
    application: application
      ? {
          status: application.status,
          identity_status: application.identity_status,
          compliance_status: application.compliance_status,
          citizenship_type: application.citizenship_type ?? null,
          submitted_at: application.submitted_at ?? null,
          reviewer_note: application.reviewer_note ?? null,
          reverification_due_at: application.reverification_due_at ?? null,
        }
      : null,
    summary: {
      ordersDone: completed.length,
      totalEarned: sum(completed.map(order => num(order.total_price))),
      averageRating: ratingOf(reviews),
      ratingCount: reviews.length,
      dishCount: cookDishes(profile.id).length,
    },
    listings: cookDishes(profile.id).map(listing => ({
      id: listing.id,
      title: listing.title,
      cuisine: listing.cuisine ?? null,
      status: listing.status,
      is_active: listing.is_active !== false,
    })),
    complianceDocuments: verificationDocumentsFor(profile.user_id),
    identityDocuments: [],
    canReviewIdentity: false,
  };
};

type DishStatus = 'active' | 'inactive' | 'pending' | 'rejected';

const dishStatus = (listing: MockRow): DishStatus => {
  if (listing.status === 'rejected') return 'rejected';
  if (listing.status === 'pending') return 'pending';
  return listing.is_active === false ? 'inactive' : 'active';
};

const openReportsForListing = (listingId: unknown): MockRow[] =>
  rows('reports').filter(
    report =>
      report.target_type === 'listing' &&
      report.target_id === listingId &&
      ['pending', 'reviewing'].includes(String(report.status))
  );

const managedDish = (listing: MockRow) => {
  const cook = cookOfListing(listing);
  const reviews = reviewsFor(listing.id);
  return {
    id: String(listing.id),
    displayId: shortId(listing.id),
    cookId: String(listing.cook_id),
    cookUserId: String(cook?.user_id ?? ''),
    title: String(listing.title),
    cookName: personName(cook),
    restaurantName: text(cook?.restaurant_name),
    cuisine: text(listing.cuisine),
    price: num(listing.price),
    imageUrl: text(listing.image_url),
    reviewStatus: String(listing.status),
    isActive: listing.is_active !== false,
    status: dishStatus(listing),
    createdAt: String(listing.created_at),
    totalOrders: rows('orders').filter(
      order => order.listing_id === listing.id && order.status !== 'cancelled'
    ).length,
    averageRating: ratingOf(reviews),
    ratingCount: reviews.length,
    openReportCount: openReportsForListing(listing.id).length,
  };
};

const managedDishDetails = (listing: MockRow) => {
  const cook = cookOfListing(listing);
  const settings = settingsFor(listing.id);
  const schedule = rows('selling_schedules').find(row => row.id === settings.selling_schedule_id);
  return {
    dish: {
      ...managedDish(listing),
      description: text(listing.description),
      dietaryTags: strings(listing.dietary_tags),
      ingredients: strings(listing.ingredients),
      menuCategory: String(listing.menu_category ?? 'Mains'),
      cookAddress: fullAddress(cook),
      freeDeliveryThreshold:
        cook?.free_delivery_threshold == null ? null : num(cook.free_delivery_threshold),
      portionsSold: rows('orders')
        .filter(order => order.listing_id === listing.id && order.status === 'completed')
        .reduce((total, order) => total + num(order.quantity), 0),
    },
    optionGroups: optionGroupsFor(listing.id),
    availability: {
      settings: {
        enabled: settings.enabled !== false,
        scheduleMode: schedule ? 'selling_schedule' : 'recurring',
        maxOrdersPerWindow: 20,
        dailyStockLimit:
          settings.daily_stock_limit == null ? null : num(settings.daily_stock_limit),
      },
      openingHours: openingHoursFor(listing.cook_id),
      sellingSchedule: schedule ? scheduleView(schedule) : null,
    },
    reviews: reviewsFor(listing.id).map(review => {
      const customer = profileById(review.customer_id);
      return {
        id: review.id,
        rating: num(review.rating),
        comment: text(review.comment),
        createdAt: text(review.created_at),
        customerName: personName(customer),
        customerImageUrl: text(customer?.profile_image),
      };
    }),
    reports: rows('reports')
      .filter(report => report.target_type === 'listing' && report.target_id === listing.id)
      .map(report => ({
        id: report.id,
        reporter_id: report.reporter_id,
        target_label: report.target_label,
        reason: report.reason,
        details: report.details ?? null,
        status: report.status,
        created_at: report.created_at,
        reviewed_by: report.reviewed_by ?? null,
        resolved_at: report.resolved_at ?? null,
        resolution_note: report.resolution_note ?? null,
      })),
    reviewHistory: [],
  };
};

const managedPayment = (order: MockRow) => {
  const payment = ensurePayment(order);
  const customer = customerOfOrder(order);
  const cook = cookOfOrder(order);
  const refund = refundFor(order.id);
  return {
    id: String(order.id),
    transactionCode: `DP-${shortId(order.id)}`,
    checkoutId: String(order.checkout_id ?? order.id),
    representativeOrderId: String(order.id),
    orderDisplayId: shortId(order.id),
    customerId: String(customer?.id ?? ''),
    customerName: personName(customer),
    customerAvatarUrl: text(customer?.profile_image),
    cookId: String(cook?.id ?? ''),
    cookName: displayName(cook),
    cookAvatarUrl: text(cook?.profile_image),
    grossAmount: num(payment.amount),
    cookPayout: num(payment.amount),
    paymentMethod: String(payment.method),
    collectionModel: 'direct_to_cook',
    directState: text(payment.state),
    paymentStatus: String(order.payment_status ?? 'pending'),
    payoutStatus: payment.state === 'confirmed' ? 'settled_directly' : 'awaiting_customer',
    payoutAvailableAt: null,
    payoutHoldReason: null,
    refundStatus: refund ? String(refund.status) : null,
    refundId: refund ? String(refund.id) : null,
    createdAt: String(order.created_at),
  };
};

const managedPaymentDetails = (order: MockRow) => {
  const payment = ensurePayment(order);
  const listing = listingById(order.listing_id);
  const customer = customerOfOrder(order);
  const cook = cookOfOrder(order);
  const job = deliveryJobOf(order);
  const handoff = rows('pickup_handoffs').find(row => row.order_id === order.id);
  const amount = num(payment.amount);
  const deliveryFee = order.fulfillment_type === 'delivery' ? 8 : 0;
  return {
    payment: managedPayment(order),
    breakdown: {
      foodSubtotal: amount,
      deliveryFee,
      grossAmount: round2(amount + deliveryFee),
      processingFee: 0,
      cookPayout: amount,
    },
    transaction: {
      id: String(order.id),
      transaction_code: `DP-${shortId(order.id)}`,
      gateway: 'direct',
      gateway_reference: text(payment.reference),
      payment_method: String(payment.method),
      status: String(payment.state),
      payout_status: payment.state === 'confirmed' ? 'settled_directly' : 'awaiting_customer',
      payout_available_at: null,
      payout_hold_reason: null,
      created_at: String(order.created_at),
    },
    customer: customer
      ? {
          id: String(customer.id),
          user_id: String(customer.user_id),
          full_name: text(customer.full_name),
          profile_image: text(customer.profile_image),
        }
      : null,
    cook: cook
      ? {
          id: String(cook.id),
          user_id: String(cook.user_id),
          full_name: text(cook.full_name),
          restaurant_name: text(cook.restaurant_name),
          profile_image: text(cook.profile_image),
        }
      : null,
    orders: [
      {
        id: String(order.id),
        title: String(listing?.title ?? 'Dish'),
        imageUrl: text(listing?.image_url),
        quantity: num(order.quantity, 1),
        totalPrice: num(order.total_price),
        status: text(order.status),
      },
    ],
    fulfillmentType: String(order.fulfillment_type ?? 'pickup'),
    completedAt: text(order.completed_at),
    delivery: job
      ? {
          id: String(job.id),
          provider: String(job.provider ?? 'lalamove'),
          provider_order_id: text(job.provider_order_id),
          provider_status: text(job.provider_status),
          status: String(job.status),
          proof_of_delivery_url: text(job.proof_of_delivery_url),
          delivered_at: text(job.delivered_at),
          driver_name: text(job.driver_name),
          driver_plate_number: text(job.driver_plate_number),
        }
      : null,
    pickupHandoff: handoff
      ? {
          checkout_id: String(order.checkout_id ?? order.id),
          verified_at: text(handoff.verified_at),
          verified_by: handoff.verified_at ? String(cook?.user_id ?? '') : null,
          created_at: String(handoff.created_at),
        }
      : null,
    refunds: rows('refund_requests')
      .filter(request => request.order_id === order.id)
      .map(managedRefund),
    policy: { refundWindowMinutes: REFUND_WINDOW_MINUTES },
  };
};

const reportView = (report: MockRow) => {
  const reporter = profileById(report.reporter_id);
  return {
    id: report.id,
    reporter_id: report.reporter_id,
    target_type: report.target_type,
    target_id: report.target_id,
    target_label: report.target_label,
    target_snapshot: {},
    reason: report.reason,
    details: report.details ?? null,
    status: report.status,
    created_at: report.created_at,
    updated_at: report.updated_at ?? report.created_at,
    reviewed_by: report.reviewed_by ?? null,
    resolved_at: report.resolved_at ?? null,
    resolution_note: report.resolution_note ?? null,
    profiles: reporter
      ? {
          full_name: personName(reporter),
          profile_image: text(reporter.profile_image),
          user_id: String(reporter.user_id),
        }
      : null,
  };
};

const readActivity = new Set<string>();

const adminActivity = () => {
  const items: MockRow[] = [];
  rows('orders')
    .filter(order => order.status === 'pending')
    .forEach(order => {
      const listing = listingById(order.listing_id);
      items.push({
        id: `order-${String(order.id)}`,
        type: 'order',
        title: 'New order',
        body: `${personName(customerOfOrder(order))} ordered ${num(order.quantity, 1)}× ${String(
          listing?.title ?? 'a dish'
        )} from ${displayName(cookOfOrder(order))}.`,
        imageUrl: listing?.image_url ?? null,
        createdAt: order.created_at,
        deepLink: { pathname: '/admin/orders', params: { orderId: order.id } },
      });
    });
  rows('listings')
    .filter(listing => listing.status === 'pending')
    .forEach(listing => {
      const cook = cookOfListing(listing);
      items.push({
        id: `dish-${String(listing.id)}`,
        type: 'cook',
        title: 'Dish awaiting approval',
        body: `${displayName(cook)} submitted ${String(listing.title)}.`,
        imageUrl: listing.image_url ?? null,
        createdAt: listing.created_at,
        deepLink: { pathname: '/admin/cooks', params: { userId: cook?.user_id } },
      });
    });
  rows('reports')
    .filter(report => ['pending', 'reviewing'].includes(String(report.status)))
    .forEach(report => {
      items.push({
        id: `report-${String(report.id)}`,
        type: 'report',
        title: 'New report',
        body: `${personName(profileById(report.reporter_id))} reported ${String(report.target_label)}.`,
        imageUrl: null,
        createdAt: report.created_at,
        deepLink: { pathname: '/admin/moderation', params: { reportId: report.id } },
      });
    });
  rows('refund_requests')
    .filter(request => request.status === 'pending')
    .forEach(request => {
      items.push({
        id: `refund-${String(request.id)}`,
        type: 'payment',
        title: 'Refund review requested',
        body: `${personName(customerOfOrder(orderById(request.order_id) ?? {}))} asked for a refund review.`,
        imageUrl: null,
        createdAt: request.created_at,
        deepLink: { pathname: '/admin/payments', params: { paymentId: request.order_id } },
      });
    });
  return items
    .sort(newest('createdAt'))
    .map(item => ({ ...item, unread: !readActivity.has(String(item.id)) }));
};

const adminOverview = (period: string) => {
  const orders = rows('orders');
  const completed = orders.filter(order => order.status === 'completed');
  const countBy = (items: MockRow[], key: string): Record<string, number> =>
    items.reduce<Record<string, number>>((acc, item) => {
      const value = String(item[key] ?? 'unknown');
      acc[value] = (acc[value] ?? 0) + 1;
      return acc;
    }, {});
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const salesSeries = [6, 5, 4, 3, 2, 1, 0].map(offset => {
    const date = malaysiaDateKey(-offset);
    const dayOrders = completed.filter(order => order.scheduled_date === date);
    return {
      label: dayLabels[new Date(`${date}T00:00:00+08:00`).getDay()],
      value: sum(dayOrders.map(order => num(order.total_price))),
      orders: dayOrders.length,
    };
  });
  return {
    period,
    generatedAt: nowIso(),
    summary: {
      totalUsers: rows('profiles').length,
      totalCooks: cookProfiles().length,
      totalDishes: rows('listings').length,
      totalOrders: orders.length,
      recordedOrderValue: sum(
        orders.filter(order => order.status !== 'cancelled').map(order => num(order.total_price))
      ),
      pendingActions: adminActivity().filter(item => item.unread).length,
    },
    salesSeries,
    breakdowns: {
      accounts: {
        users: rows('profiles').length - cookProfiles().length,
        cooks: cookProfiles().length,
      },
      fulfillment: {
        pickup: orders.filter(order => order.fulfillment_type !== 'delivery').length,
        delivery: orders.filter(order => order.fulfillment_type === 'delivery').length,
      },
      orderStatus: countBy(orders, 'status'),
      dishStatus: countBy(rows('listings'), 'status'),
    },
    topCooks: cookProfiles()
      .map(profile => {
        const cookOrders = orders.filter(
          order => cookOfOrder(order)?.id === profile.id && order.status !== 'cancelled'
        );
        return {
          id: String(profile.id),
          displayId: shortId(profile.id),
          name: displayName(profile),
          ownerName: personName(profile),
          avatarUrl: text(profile.profile_image),
          cuisine: String(cookDishes(profile.id)[0]?.cuisine ?? 'Malay'),
          totalOrders: cookOrders.length,
          averageRating: ratingOf(reviewsForCook(profile.id)),
          recordedOrderValue: sum(cookOrders.map(order => num(order.total_price))),
        };
      })
      .sort((left, right) => right.recordedOrderValue - left.recordedOrderValue),
    recentOrders: [...orders]
      .sort(newest())
      .slice(0, 8)
      .map(order => {
        const listing = listingById(order.listing_id);
        return {
          id: String(order.id),
          displayId: shortId(order.id),
          mealName: String(listing?.title ?? 'Dish'),
          imageUrl: text(listing?.image_url),
          customerName: personName(customerOfOrder(order)),
          cookName: displayName(cookOfOrder(order)),
          fulfillmentType: String(order.fulfillment_type ?? 'pickup'),
          orderValue: num(order.total_price),
          status: String(order.status),
          createdAt: text(order.created_at),
        };
      }),
  };
};

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const handleAdmin = (
  method: string,
  pathname: string,
  url: URL,
  body: MockRow
): MockResponse | null => {
  const path = pathname.replace(/^\/api\/admin/, '') || '/';
  const match = (pattern: RegExp): RegExpMatchArray | null => path.match(pattern);
  let found: RegExpMatchArray | null;

  if (method === 'GET' && path === '/session') {
    const profile = profileById(DEMO_PROFILE_ID);
    return json({
      admin: {
        userId: DEMO_USER_ID,
        email: 'aisha@chefin.app',
        fullName: personName(profile),
        profileImage: profile?.profile_image ?? null,
      },
    });
  }
  if (method === 'GET' && path === '/overview') {
    return json(adminOverview(url.searchParams.get('period') ?? '30d'));
  }
  if (method === 'GET' && path === '/activity') return json({ activity: adminActivity() });
  if (method === 'POST' && path === '/activity/read') {
    strings(body.activityIds).forEach(id => readActivity.add(id));
    return json({ success: true });
  }

  // Users
  if (method === 'GET' && path === '/users') {
    const filter = url.searchParams.get('filter') ?? 'all';
    const all = rows('profiles').map(managedUser);
    const filtered = all
      .filter(user => {
        if (filter === 'cooks') return user.roles.includes('cook');
        if (filter === 'customers') return user.primaryRole === 'Customer';
        if (filter === 'admins') return user.roles.includes('admin');
        if (filter === 'pending_verification') return user.pendingVerification;
        if (filter === 'flagged') return user.reportCount > 0;
        if (filter === 'suspended') return user.status === 'suspended';
        if (filter === 'deactivated') return user.status === 'deactivated';
        return true;
      })
      .filter(user => matchesSearch(url, user.name, user.email, user.phone, user.displayId));
    const sorted = sortByDate(
      filtered.map(user => ({ ...user, createdAt: user.joinedAt })),
      url
    ).map(({ createdAt: _createdAt, ...user }) => user);
    const page = pageOf(sorted, url);
    return json({
      stats: {
        totalUsers: all.length,
        activeCooks: all.filter(user => user.roles.includes('cook') && user.status === 'active')
          .length,
        activeCustomers: all.filter(
          user => user.roles.includes('customer') && user.status === 'active'
        ).length,
        flagged: all.filter(user => user.reportCount > 0).length,
        pendingVerification: all.filter(user => user.pendingVerification).length,
      },
      users: page.items,
      pagination: page.pagination,
    });
  }
  if (method === 'POST' && path === '/users/invite') {
    return json({ success: true, userId: nextMockId() });
  }
  if ((found = match(/^\/users\/([^/]+)$/))) {
    const profile = profileByUserId(found[1]) ?? profileById(found[1]);
    if (!profile) return notFound('User not found.');
    if (method === 'GET') return json(managedUserDetails(profile));
    if (body.fullName) profile.full_name = body.fullName;
    if (body.phone !== undefined) profile.phone_number = body.phone;
    return json({ success: true });
  }
  if ((found = match(/^\/users\/([^/]+)\/([^/]+)$/)) && method === 'POST') {
    const profile = profileByUserId(found[1]) ?? profileById(found[1]);
    if (!profile) return notFound('User not found.');
    const action = found[2];
    if (action === 'suspend') {
      profile.account_status = 'suspended';
      profile.suspension_reason = text(body.reason);
      profile.suspension_ends_at = text(body.endsAt);
    } else if (action === 'deactivate') {
      profile.account_status = 'deactivated';
    } else if (action === 'reactivate' || action === 'unsuspend' || action === 'restore') {
      profile.account_status = 'active';
      profile.suspension_reason = null;
      profile.suspension_ends_at = null;
    }
    return json({ success: true });
  }

  // Moderation
  if (method === 'GET' && path === '/moderation') {
    const status = url.searchParams.get('status') ?? 'open';
    const all = rows('reports');
    const reports = all
      .filter(report =>
        status === 'open' || status === 'all'
          ? status === 'all' || ['pending', 'reviewing'].includes(String(report.status))
          : report.status === status
      )
      .filter(report => matchesSearch(url, report.target_label, report.reason, report.details))
      .sort(newest())
      .map(reportView);
    const counts = { pending: 0, reviewing: 0, actioned: 0, dismissed: 0 } as Record<
      string,
      number
    >;
    all.forEach(report => {
      counts[String(report.status)] = (counts[String(report.status)] ?? 0) + 1;
    });
    return json({ reports, counts });
  }
  if ((found = match(/^\/moderation\/([^/]+)$/)) && method !== 'GET') {
    const report = rows('reports').find(row => row.id === found?.[1]);
    if (!report) return notFound('Report not found.');
    if (body.status) report.status = body.status;
    if (body.resolutionNote !== undefined) report.resolution_note = body.resolutionNote;
    if (['actioned', 'dismissed'].includes(String(body.status))) {
      report.resolved_at = nowIso();
      report.reviewed_by = DEMO_USER_ID;
    }
    report.updated_at = nowIso();
    return json({ success: true });
  }

  // Cooks
  if (method === 'GET' && path === '/cooks') {
    const filter = url.searchParams.get('filter') ?? 'all';
    const all = cookProfiles().map(managedCook);
    const filtered = all
      .filter(cook => {
        if (filter === 'active') return cook.eligibleToSell;
        if (filter === 'inactive') return !cook.eligibleToSell;
        if (filter === 'pending') return cook.applicationStatus === 'pending';
        if (filter === 'reverification') return Boolean(cook.reverificationDueAt);
        if (filter === 'rejected') return cook.applicationStatus === 'rejected';
        return true;
      })
      .filter(cook => matchesSearch(url, cook.name, cook.restaurantName, cook.email, cook.address));
    const sorted = sortByDate(
      filtered.map(cook => ({ ...cook, createdAt: cook.joinedAt })),
      url
    ).map(({ createdAt: _createdAt, ...cook }) => cook);
    const page = pageOf(sorted, url);
    return json({
      stats: {
        totalCooks: all.length,
        activeCooks: all.filter(cook => cook.eligibleToSell).length,
        pendingVerification: all.filter(cook => cook.applicationStatus === 'pending').length,
        reverificationRequired: all.filter(cook => cook.reverificationDueAt).length,
      },
      cooks: page.items,
      pagination: page.pagination,
    });
  }
  if ((found = match(/^\/cooks\/([^/]+)$/)) && method === 'GET') {
    const profile = profileByUserId(found[1]) ?? profileById(found[1]);
    if (!profile) return notFound('Cook not found.');
    return json(managedCookDetails(profile));
  }
  if ((found = match(/^\/cooks\/([^/]+)\/identity\/([^/]+)\/file$/)) && method === 'GET') {
    return json({ fileUrl: SAMPLE_DOCUMENT_URL });
  }
  if ((found = match(/^\/cooks\/([^/]+)\/application\/([^/]+)$/)) && method === 'POST') {
    const profile = profileByUserId(found[1]) ?? profileById(found[1]);
    const application = profile ? applicationFor(profile.user_id) : undefined;
    if (application) {
      application.status = found[2] === 'reject' ? 'rejected' : 'approved';
      application.reviewer_note = text(body.note ?? body.reason);
    }
    return json({ success: true });
  }
  if ((found = match(/^\/cooks\/([^/]+)\/hide-listings$/)) && method === 'POST') {
    const profile = profileByUserId(found[1]) ?? profileById(found[1]);
    if (profile) cookDishes(profile.id).forEach(listing => (listing.is_active = false));
    return json({ success: true });
  }
  if (match(/^\/cooks\/[^/]+\/identity\/[^/]+\/review$/) && method === 'POST') {
    return json({ success: true });
  }

  // Dishes
  if (method === 'GET' && path === '/dishes') {
    const filter = url.searchParams.get('filter') ?? 'all';
    const all = rows('listings').map(managedDish);
    const filtered = all
      .filter(dish => {
        if (filter === 'flagged') return dish.openReportCount > 0;
        if (filter === 'all') return true;
        return dish.status === filter;
      })
      .filter(dish =>
        matchesSearch(url, dish.title, dish.cookName, dish.restaurantName, dish.cuisine)
      );
    const page = pageOf(sortByDate(filtered, url), url);
    const prices = all.map(dish => dish.price);
    return json({
      stats: {
        totalDishes: all.length,
        activeDishes: all.filter(dish => dish.status === 'active').length,
        inactiveDishes: all.filter(dish => dish.status === 'inactive').length,
        pendingReview: all.filter(dish => dish.status === 'pending').length,
        flaggedDishes: all.filter(dish => dish.openReportCount > 0).length,
        averagePrice: prices.length ? round2(sum(prices) / prices.length) : 0,
      },
      dishes: page.items,
      pagination: page.pagination,
    });
  }
  if ((found = match(/^\/dishes\/([^/]+)$/)) && method === 'GET') {
    const listing = listingById(found[1]);
    if (!listing) return notFound('Dish not found.');
    return json(managedDishDetails(listing));
  }
  if ((found = match(/^\/dishes\/([^/]+)\/action$/)) && method === 'POST') {
    const listing = listingById(found[1]);
    if (!listing) return notFound('Dish not found.');
    const action = String(body.action ?? '');
    if (action === 'approve') listing.status = 'approved';
    if (action === 'reject') listing.status = 'rejected';
    if (action === 'unpublish') listing.is_active = false;
    if (action === 'republish') listing.is_active = true;
    if (action === 'clear_rejection') listing.status = 'pending';
    return json({
      success: true,
      listing: { id: listing.id, status: listing.status, is_active: listing.is_active },
    });
  }

  // Orders
  if (method === 'GET' && path === '/orders') {
    const filter = url.searchParams.get('filter') ?? 'all';
    const all = rows('orders').map(managedOrderItem);
    const filtered = all
      .filter(order => {
        if (filter === 'live') return ['preparing', 'ready'].includes(order.status);
        if (filter === 'attention') return order.status === 'attention' || order.openAlertCount > 0;
        if (filter === 'disputed') return order.hasOpenDispute;
        if (filter === 'all') return true;
        return order.status === filter;
      })
      .filter(order => {
        const cookId = url.searchParams.get('cookId');
        const customerId = url.searchParams.get('customerId');
        const row = orderById(order.representativeOrderId);
        if (cookId && cookOfOrder(row ?? {})?.id !== cookId) return false;
        if (customerId && row?.customer_id !== customerId) return false;
        return true;
      })
      .filter(order =>
        matchesSearch(
          url,
          order.displayId,
          order.customerName,
          order.cookName,
          order.items[0]?.title
        )
      );
    const page = pageOf(sortByDate(filtered, url), url, 'totalItems');
    const completed = all.filter(order => order.status === 'completed').length;
    const cancelled = all.filter(order => order.status === 'cancelled').length;
    return json({
      orders: page.items,
      stats: {
        totalOrders: all.length,
        activeNow: all.filter(order => ['pending', 'preparing', 'ready'].includes(order.status))
          .length,
        completionRate: all.length ? Math.round((completed / all.length) * 100) : 0,
        cancellationRate: all.length ? Math.round((cancelled / all.length) * 100) : 0,
        openDisputes: all.filter(order => order.hasOpenDispute).length,
        needsAttention: all.filter(order => order.status === 'attention').length,
      },
      counts: {
        all: all.length,
        live: all.filter(order => ['preparing', 'ready'].includes(order.status)).length,
        pending: all.filter(order => order.status === 'pending').length,
        completed,
        cancelled,
        attention: all.filter(order => order.status === 'attention').length,
        disputed: all.filter(order => order.hasOpenDispute).length,
      },
      pagination: page.pagination,
      generatedAt: nowIso(),
    });
  }
  if ((found = match(/^\/orders\/disputes\/([^/]+)$/)) && method !== 'GET') {
    const dispute = rows('order_disputes').find(row => row.id === found?.[1]);
    if (!dispute) return notFound('Dispute not found.');
    Object.assign(dispute, {
      status: body.status ?? dispute.status,
      resolution: body.resolution ?? dispute.resolution ?? null,
      resolution_note: body.resolutionNote ?? body.note ?? dispute.resolution_note ?? null,
      resolved_at: ['resolved', 'dismissed'].includes(String(body.status)) ? nowIso() : null,
      updated_at: nowIso(),
    });
    return json({ success: true, dispute: disputeView(dispute) });
  }
  if ((found = match(/^\/orders\/([^/]+)$/)) && method === 'GET') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    return json({ order: managedOrderDetails(order), history: orderHistory(order) });
  }
  if ((found = match(/^\/orders\/([^/]+)\/([^/]+)$/))) {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const action = found[2];
    if (action === 'reveal') {
      const customer = customerOfOrder(order);
      const cook = cookOfOrder(order);
      return json({
        contact: {
          revealed: true,
          customerPhone: text(customer?.phone_number),
          cookPhone: text(cook?.phone_number),
          pickupAddress: fullAddress(cook) || null,
          deliveryAddress:
            order.fulfillment_type === 'delivery' ? fullAddress(customer) || null : null,
          deliveryInstructions: null,
          driverPhone: text(deliveryJobOf(order)?.driver_phone),
        },
      });
    }
    if (action === 'cancel') {
      cancelOrder(order, 'admin', text(body.reason));
      return json({
        success: true,
        checkoutId: order.checkout_id ?? order.id,
        orderIds: [order.id],
      });
    }
    if (action === 'complete') {
      completeOrder(order, 'admin');
      return json({
        success: true,
        checkoutId: order.checkout_id ?? order.id,
        orderIds: [order.id],
      });
    }
    if (action === 'handoff-evidence') return json({ fileUrl: SAMPLE_PHOTO_URL });
    if (action === 'disputes' && method === 'POST') {
      const dispute: MockRow = {
        id: nextMockId(),
        checkout_id: order.checkout_id ?? order.id,
        representative_order_id: order.id,
        complainant_type: body.complainantType ?? 'customer',
        reason: body.reason ?? 'other',
        details: body.details ?? '',
        evidence_urls: [],
        status: 'open',
        resolution: null,
        resolution_note: null,
        resolved_at: null,
        created_at: nowIso(),
        updated_at: nowIso(),
      };
      rows('order_disputes').push(dispute);
      return json({ success: true, dispute: disputeView(dispute) });
    }
    return json({ success: true });
  }

  // Payments
  if (method === 'GET' && path === '/payments') {
    const filter = url.searchParams.get('filter') ?? 'all';
    const all = rows('orders').map(managedPayment);
    const filtered = all
      .filter(payment => {
        if (filter === 'payouts') return payment.directState === 'confirmed';
        if (filter === 'refunds') return Boolean(payment.refundId);
        if (filter === 'failed') return payment.paymentStatus === 'failed';
        if (filter === 'held') return payment.directState === 'verification_pending';
        return true;
      })
      .filter(payment =>
        matchesSearch(url, payment.transactionCode, payment.customerName, payment.cookName)
      );
    const page = pageOf(sortByDate(filtered, url), url);
    const pendingRefunds = rows('refund_requests').filter(request => request.status === 'pending');
    return json({
      payments: page.items,
      stats: {
        grossRevenue: sum(
          all
            .filter(payment => payment.directState === 'confirmed')
            .map(payment => payment.grossAmount)
        ),
        cookPayoutsDue: sum(
          all
            .filter(
              payment =>
                payment.directState !== 'confirmed' && payment.paymentStatus !== 'cancelled'
            )
            .map(payment => payment.grossAmount)
        ),
        heldFunds: 0,
        failedPayments: 0,
        pendingRefunds: pendingRefunds.length,
      },
      counts: {
        all: all.length,
        payouts: all.filter(payment => payment.directState === 'confirmed').length,
        refunds: all.filter(payment => payment.refundId).length,
        failed: 0,
        held: all.filter(payment => payment.directState === 'verification_pending').length,
      },
      pagination: page.pagination,
      generatedAt: nowIso(),
    });
  }
  if ((found = match(/^\/payments\/refunds\/([^/]+)\/evidence\/[^/]+$/)) && method === 'GET') {
    return json({ fileUrl: SAMPLE_PHOTO_URL });
  }
  if ((found = match(/^\/payments\/refunds\/([^/]+)$/)) && method !== 'GET') {
    const request = rows('refund_requests').find(row => row.id === found?.[1]);
    if (!request) return notFound('Refund request not found.');
    Object.assign(request, {
      status: body.status ?? body.decision ?? request.status,
      decision_note: body.decisionNote ?? body.note ?? request.decision_note ?? null,
      reviewed_by: DEMO_USER_ID,
      reviewed_at: nowIso(),
      updated_at: nowIso(),
    });
    return json({ success: true, refund: managedRefund(request) });
  }
  if ((found = match(/^\/payments\/([^/]+)$/)) && method === 'GET') {
    const order = orderById(found[1]);
    if (!order) return notFound('Payment not found.');
    return json(managedPaymentDetails(order));
  }
  if ((found = match(/^\/payments\/([^/]+)\/refunds$/)) && method === 'POST') {
    const order = orderById(found[1]);
    if (!order) return notFound('Payment not found.');
    const request: MockRow = {
      id: nextMockId(),
      order_id: order.id,
      reason_code: body.reasonCode ?? 'other',
      reason_details: body.reasonDetails ?? body.details ?? '',
      status: 'pending',
      decision_note: null,
      source: 'admin',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    rows('refund_requests').push(request);
    return json({ success: true, refund: managedRefund(request) });
  }
  if (match(/^\/payments\/[^/]+\/[^/]+$/) && method === 'POST') return json({ success: true });

  return null;
};

const handle = async (
  method: string,
  pathname: string,
  url: URL,
  body: MockRow
): Promise<MockResponse> => {
  const match = (pattern: RegExp): RegExpMatchArray | null => pathname.match(pattern);
  let found: RegExpMatchArray | null;

  // Auth ------------------------------------------------------------------
  if (method === 'POST' && pathname === '/api/auth/check-email') return json({ exists: true });
  if (method === 'POST' && pathname === '/api/auth/sign-in-phone') return json({ success: true });
  if (method === 'POST' && pathname === '/api/auth/verify-otp') {
    const session = demoAuthSession();
    return json({ success: true, session, user: session.user });
  }

  // Discovery -------------------------------------------------------------
  if (
    method === 'GET' &&
    (pathname === '/api/listings/all-listings' || pathname === '/api/listings')
  ) {
    return json(visibleListings(url.searchParams.get('query') ?? undefined));
  }
  if (method === 'GET' && pathname === '/api/home/popular-chefin-listings') {
    return json(visibleListings());
  }
  if (method === 'POST' && pathname === '/api/home/nearest-chefin-listings') {
    return json(visibleListings(String(body.query ?? ''), String(body.cuisine ?? '')));
  }
  if ((found = match(/^\/api\/id\/([^/]+)\/profile$/)) && method === 'GET') {
    const payload = restaurantProfilePayload(found[1]);
    return payload ? json(payload) : notFound('Restaurant not found.');
  }
  if ((found = match(/^\/api\/id\/([^/]+)$/)) && method === 'GET') {
    const payload = restaurantPayload(found[1]);
    return payload ? json(payload) : notFound('Restaurant not found.');
  }
  if ((found = match(/^\/api\/listings\/([^/]+)$/)) && method === 'GET') {
    const listing = listingById(found[1]);
    if (!listing) return notFound('Listing not found.');
    return json({ ...discoveryRow(listing), option_groups: optionGroupsFor(listing.id) });
  }
  if (method === 'POST' && pathname === '/api/listings') {
    const listing: MockRow = {
      id: nextMockId(),
      cook_id: DEMO_PROFILE_ID,
      status: 'pending',
      is_active: true,
      dietary_tags: [],
      ingredients: [],
      menu_category: 'Mains',
      created_at: nowIso(),
      ...body,
    };
    rows('listings').push(listing);
    return json({ success: true, listing }, 201);
  }

  // Availability ----------------------------------------------------------
  if (method === 'POST' && pathname === '/api/availability/batch') {
    const listingIds = strings(body.listingIds);
    return json({
      availability: listingIds.flatMap(availabilityRecordsFor),
      summaries: Object.fromEntries(listingIds.map(id => [id, availabilitySummary(id)])),
    });
  }
  if (method === 'GET' && pathname === '/api/availability/cook/menu') return json(cookMenu());
  if (pathname === '/api/availability/cook/opening-hours') {
    if (method === 'PUT') {
      return json({
        success: true,
        openingHours: replaceOpeningHours(DEMO_PROFILE_ID, list(body.windows)),
        specialHours: specialHoursFor(DEMO_PROFILE_ID),
      });
    }
    return json({
      openingHours: openingHoursFor(DEMO_PROFILE_ID),
      specialHours: specialHoursFor(DEMO_PROFILE_ID),
    });
  }
  if (method === 'PUT' && pathname === '/api/availability/cook/special-hours') {
    return json({ success: true, specialHours: saveSpecialHours(DEMO_PROFILE_ID, body) });
  }
  if (
    (found = match(/^\/api\/availability\/cook\/special-hours\/([^/]+)$/)) &&
    method === 'DELETE'
  ) {
    const date = decodeURIComponent(found[1]);
    mockDb.tables.special_hours = rows('special_hours').filter(
      row => !(row.cook_id === DEMO_PROFILE_ID && row.service_date === date)
    );
    return json({ success: true, specialHours: specialHoursFor(DEMO_PROFILE_ID) });
  }
  if (pathname === '/api/availability/cook/selling-schedules') {
    if (method === 'POST') {
      return json({ success: true, schedule: saveSchedule(DEMO_PROFILE_ID, body) }, 201);
    }
    return json({
      schedules: schedulesFor(DEMO_PROFILE_ID),
      listings: cookDishes(DEMO_PROFILE_ID).map(listing => ({
        id: listing.id,
        title: listing.title,
        image_url: listing.image_url,
        menu_category: listing.menu_category,
        status: listing.status,
      })),
    });
  }
  if ((found = match(/^\/api\/availability\/cook\/selling-schedules\/([^/]+)$/))) {
    const scheduleId = found[1];
    const existing = rows('selling_schedules').find(row => row.id === scheduleId);
    if (!existing) return notFound('Selling schedule not found.');
    if (method === 'DELETE') {
      assignSchedule(scheduleId, []);
      mockDb.tables.selling_schedules = rows('selling_schedules').filter(
        row => row.id !== scheduleId
      );
      return json({ success: true });
    }
    if (method === 'GET') return json({ schedule: scheduleView(existing) });
    return json({ success: true, schedule: saveSchedule(DEMO_PROFILE_ID, body, scheduleId) });
  }
  if (
    (found = match(
      /^\/api\/availability\/cook\/listings\/([^/]+)\/(settings|orders|selling-schedule)$/
    ))
  ) {
    const listing = listingById(found[1]);
    if (!listing) return notFound('Dish not found.');
    const settings = settingsFor(listing.id);
    if (method === 'GET') return json({ settings, availability: dishState(listing.id) });
    if (found[2] === 'settings') {
      if ('enabled' in body) settings.enabled = body.enabled !== false;
      if ('dailyStockLimit' in body) {
        settings.daily_stock_limit =
          body.dailyStockLimit == null ? null : num(body.dailyStockLimit);
      }
      if ('availableToday' in body) settings.available_today = body.availableToday !== false;
    } else if (found[2] === 'orders') {
      if ('available' in body) settings.available_today = body.available !== false;
    } else {
      const scheduleId = text(body.scheduleId);
      if (scheduleId && !rows('selling_schedules').some(row => row.id === scheduleId)) {
        return notFound('Selling schedule not found.');
      }
      settings.selling_schedule_id = scheduleId;
    }
    return json({ success: true, settings, availability: dishState(listing.id) });
  }
  if (pathname === '/api/availability/cook/store-status') {
    const profile = profileById(DEMO_PROFILE_ID);
    if (method === 'PATCH' && profile) {
      profile.store_status = body.status ?? profile.store_status;
      if (body.busyPrepMinutes != null) profile.store_busy_prep_minutes = body.busyPrepMinutes;
      profile.store_paused_until = body.pausedUntil ?? null;
    }
    return json({
      success: true,
      storeStatus: profile?.store_status ?? 'open',
      busyPrepMinutes: profile?.store_busy_prep_minutes ?? 15,
      pausedUntil: profile?.store_paused_until ?? null,
    });
  }
  if ((found = match(/^\/api\/availability\/([^/]+)$/)) && method === 'GET') {
    const records = availabilityRecordsFor(found[1]);
    const summary = availabilitySummary(found[1]);
    return json({
      available: records.length > 0 && summary.currentlyAvailable,
      ...summary,
      availability: records,
    });
  }

  // Cook menu option groups ----------------------------------------------
  if (pathname === '/api/cook-menu/option-groups') {
    if (method === 'POST') {
      return json({ success: true, group: groupView(saveOptionGroup(body)) }, 201);
    }
    return json({
      groups: rows('menu_option_groups')
        .filter(group => group.cook_id === DEMO_PROFILE_ID && groupIsLive(group))
        .map(groupView),
    });
  }
  if ((found = match(/^\/api\/cook-menu\/option-groups\/([^/]+)$/))) {
    const group = groupById(found[1]);
    if (!group) return notFound('Option group not found.');
    if (method === 'DELETE') {
      group.archived_at = nowIso();
      group.is_active = false;
      mockDb.tables.listing_option_groups = rows('listing_option_groups').filter(
        link => link.group_id !== group.id
      );
      return json({ success: true });
    }
    if (method === 'GET') return json({ group: groupView(group) });
    return json({ success: true, group: groupView(saveOptionGroup(body, String(group.id))) });
  }
  if (method === 'PATCH' && pathname === '/api/cook-menu/options/status') {
    const ids = strings(body.optionIds);
    const status = String(body.status ?? 'in_stock');
    rows('menu_options').forEach(option => {
      if (!ids.includes(String(option.id))) return;
      option.availability_status = status;
      option.is_available = status === 'in_stock';
      option.unavailable_until = status === 'today' ? `${todayKey()}T23:59:00+08:00` : null;
    });
    return json({ success: true, updated: ids.length });
  }

  // Account ---------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/account/status') {
    const profile = profileById(DEMO_PROFILE_ID);
    return json({
      account: {
        userId: DEMO_USER_ID,
        profileId: DEMO_PROFILE_ID,
        status: profile?.account_status ?? 'active',
        suspensionReason: profile?.suspension_reason ?? null,
        suspensionEndsAt: profile?.suspension_ends_at ?? null,
      },
    });
  }
  if (pathname === '/api/account/location') {
    const table = rows('customer_location_preferences');
    const existing = table.find(item => item.user_id === DEMO_USER_ID);
    const view = (preference?: MockRow) =>
      preference && preference.latitude != null
        ? {
            label: preference.label,
            latitude: num(preference.latitude),
            longitude: num(preference.longitude),
            source: preference.source,
            promptedAt: preference.prompted_at,
            consentedAt: preference.consented_at,
            updatedAt: preference.updated_at,
          }
        : null;
    if (method === 'GET') return json({ preference: view(existing) });
    if (method === 'DELETE') {
      mockDb.tables.customer_location_preferences = table.filter(
        item => item.user_id !== DEMO_USER_ID
      );
      return json({ success: true, preference: null });
    }
    const now = nowIso();
    const next: MockRow = {
      user_id: DEMO_USER_ID,
      label: body.label ?? 'Selected area',
      latitude: body.latitude,
      longitude: body.longitude,
      source: body.source ?? 'manual',
      prompted_at: now,
      consented_at: now,
      updated_at: now,
    };
    if (existing) Object.assign(existing, next);
    else table.push(next);
    return json({ success: true, preference: view(next) });
  }
  if (method === 'POST' && pathname === '/api/account/location/dismiss') {
    const table = rows('customer_location_preferences');
    const existing = table.find(item => item.user_id === DEMO_USER_ID);
    const now = nowIso();
    if (existing) {
      Object.assign(existing, { latitude: null, longitude: null, source: null, prompted_at: now });
    } else {
      table.push({
        user_id: DEMO_USER_ID,
        label: null,
        latitude: null,
        longitude: null,
        source: null,
        prompted_at: now,
        consented_at: null,
        updated_at: now,
      });
    }
    return json({ success: true });
  }
  if (method === 'PUT' && pathname === '/api/account/restaurant-discovery-location') {
    const profile = profileById(DEMO_PROFILE_ID);
    if (profile) {
      profile.discovery_latitude = body.latitude;
      profile.discovery_longitude = body.longitude;
      profile.discovery_label = body.label ?? null;
    }
    return json({ success: true });
  }
  if (method === 'GET' && pathname === '/api/account/favourites/availability') {
    return json({
      restaurants: rows('favourites')
        .filter(favourite => favourite.user_id === DEMO_USER_ID)
        .map(favourite => ({ cookProfileId: favourite.cook_profile_id, regionId: 'klang-valley' })),
    });
  }
  if (method === 'GET' && pathname === '/api/account/cook-performance')
    return json(cookPerformance());

  // Cook applications -----------------------------------------------------
  if (method === 'GET' && pathname === '/api/cook-applications/status') {
    const application = applicationFor(DEMO_USER_ID);
    return json({
      application: application ?? null,
      eligibility: {
        eligibleToSell: application?.status === 'approved',
        restrictedToDrafts: application?.status !== 'approved',
      },
    });
  }
  if (method === 'POST' && pathname === '/api/cook-applications/submit') {
    let application = applicationFor(DEMO_USER_ID);
    if (!application) {
      application = {
        id: nextMockId(),
        user_id: DEMO_USER_ID,
        status: 'pending',
        identity_status: 'pending',
        compliance_status: 'pending',
        citizenship_type: body.citizenshipType ?? 'citizen',
        submitted_at: nowIso(),
        reviewer_note: null,
        reverification_due_at: null,
      };
      rows('cook_applications').push(application);
    }
    return json({ success: true, application }, 201);
  }
  if (method === 'POST' && pathname === '/api/cook-applications/reverification/food-stage') {
    const application = applicationFor(DEMO_USER_ID);
    if (application) {
      application.reverification_food_submitted_at = body.skipped ? null : nowIso();
      application.reverification_food_skipped_at = body.skipped ? nowIso() : null;
    }
    return json({ success: true });
  }

  // Buyer ratings written by cooks ---------------------------------------
  if (method === 'GET' && pathname === '/api/customer-reviews/me/summary') {
    return json(buyerSummary(DEMO_PROFILE_ID, num(url.searchParams.get('limit'), 3)));
  }
  if (method === 'GET' && pathname === '/api/customer-reviews/status') {
    return json({
      reviewedOrderIds: rows('customer_reviews')
        .filter(review => review.cook_id === DEMO_PROFILE_ID)
        .map(review => review.order_id),
    });
  }
  if ((found = match(/^\/api\/customer-reviews\/customer-summary\/([^/]+)$/)) && method === 'GET') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    return json(buyerSummary(order.customer_id, num(url.searchParams.get('limit'), 3)));
  }
  if ((found = match(/^\/api\/customer-reviews\/order\/([^/]+)$/)) && method === 'GET') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const review = rows('customer_reviews').find(row => row.order_id === order.id);
    return json({
      order: reviewOrderView(order),
      review: review ? customerReviewView(review) : null,
    });
  }
  if (method === 'POST' && pathname === '/api/customer-reviews') {
    const order = orderById(body.orderId);
    if (!order) return notFound('Order not found.');
    if (rows('customer_reviews').some(row => row.order_id === order.id)) {
      return json({ error: 'This buyer has already been reviewed for this order.' }, 409);
    }
    const review: MockRow = {
      id: nextMockId(),
      order_id: order.id,
      cook_id: DEMO_PROFILE_ID,
      customer_id: order.customer_id,
      punctuality_rating: num(body.punctualityRating),
      communication_rating: num(body.communicationRating),
      handover_rating: num(body.handoverRating),
      tags: strings(body.tags),
      comment: text(body.comment),
      created_at: nowIso(),
    };
    rows('customer_reviews').push(review);
    return json({ success: true, review: customerReviewView(review) }, 201);
  }

  // Dish reviews written by customers ------------------------------------
  if ((found = match(/^\/api\/reviews\/order\/([^/]+)$/)) && method === 'GET') {
    const review = rows('reviews').find(row => row.order_id === found?.[1]);
    return json({
      review: review
        ? { id: review.id, rating: num(review.rating), comment: text(review.comment) }
        : null,
    });
  }
  if (method === 'POST' && pathname === '/api/reviews') {
    const order = orderById(body.orderId);
    if (!order) return notFound('Order not found.');
    if (rows('reviews').some(row => row.order_id === order.id)) {
      return json({ error: 'You have already reviewed this order.' }, 409);
    }
    const review: MockRow = {
      id: nextMockId(),
      customer_id: order.customer_id,
      listing_id: order.listing_id,
      order_id: order.id,
      rating: num(body.rating),
      comment: text(body.comment),
      created_at: nowIso(),
    };
    rows('reviews').push(review);
    return json({ success: true, review }, 201);
  }

  // Reports ---------------------------------------------------------------
  if ((found = match(/^\/api\/reports\/status\/([^/]+)\/([^/]+)$/)) && method === 'GET') {
    const targetId = decodeURIComponent(found[2]);
    const report = rows('reports').find(
      row =>
        row.reporter_id === DEMO_PROFILE_ID &&
        row.target_type === found?.[1] &&
        row.target_id === targetId
    );
    return json({
      reported: Boolean(report),
      report: report ? { created_at: report.created_at, status: report.status } : null,
    });
  }
  if (method === 'POST' && pathname === '/api/reports') {
    const targetType = String(body.targetType ?? 'listing');
    const targetId = String(body.targetId ?? '');
    const existing = rows('reports').find(
      row =>
        row.reporter_id === DEMO_PROFILE_ID &&
        row.target_type === targetType &&
        row.target_id === targetId
    );
    if (existing) {
      return json(
        {
          code: 'DUPLICATE_REPORT',
          error: 'You already reported this.',
          report: { created_at: existing.created_at },
        },
        409
      );
    }
    const label =
      targetType === 'listing'
        ? String(listingById(targetId)?.title ?? 'Dish')
        : displayName(profileById(targetId));
    const report: MockRow = {
      id: nextMockId(),
      reporter_id: DEMO_PROFILE_ID,
      target_type: targetType,
      target_id: targetId,
      target_label: label,
      reason: body.reason ?? 'other',
      details: text(body.details),
      status: 'pending',
      created_at: nowIso(),
      updated_at: nowIso(),
      reviewed_by: null,
      resolved_at: null,
      resolution_note: null,
    };
    rows('reports').push(report);
    return json(
      {
        success: true,
        report: { id: report.id, status: report.status, created_at: report.created_at },
      },
      201
    );
  }

  // Delivery --------------------------------------------------------------
  if (pathname === '/api/delivery/address') {
    const table = rows('customer_delivery_addresses');
    const existing = table.find(row => row.user_id === DEMO_USER_ID);
    const profile = profileById(DEMO_PROFILE_ID);
    if (method === 'GET') {
      return json({
        address: existing?.address ?? null,
        defaults: {
          recipientName: profile?.full_name ?? '',
          phoneNumber: profile?.phone_number ?? '',
        },
      });
    }
    if (method === 'DELETE') {
      mockDb.tables.customer_delivery_addresses = table.filter(row => row.user_id !== DEMO_USER_ID);
      return json({ success: true, address: null });
    }
    const address = {
      ...(body.address && typeof body.address === 'object' ? (body.address as MockRow) : body),
      updatedAt: nowIso(),
    };
    if (existing) existing.address = address;
    else table.push({ user_id: DEMO_USER_ID, address, created_at: nowIso() });
    return json({ success: true, address });
  }
  if (method === 'POST' && pathname === '/api/delivery/quote')
    return json(deliveryQuote(body), 201);

  // Orders ----------------------------------------------------------------
  if (method === 'POST' && pathname === '/api/orders/cart-status') {
    const items = list(body.items);
    const cookIds = [
      ...new Set(
        items.map(item => String(item.cookId ?? listingById(item.listingId)?.cook_id ?? ''))
      ),
    ];
    return json({
      baskets: cookIds.map(cookId => {
        const cook = profileById(cookId);
        const cookItems = items.filter(
          item => String(item.cookId ?? listingById(item.listingId)?.cook_id ?? '') === cookId
        );
        const itemStatuses = cookItems.map(item => {
          const state = dishState(item.listingId);
          const listing = listingById(item.listingId);
          const status =
            !listing || listing.status !== 'approved' || !state.enabled
              ? 'dish_unavailable'
              : !state.currentlyAvailable
                ? 'out_of_stock'
                : 'ready';
          return {
            listingId: String(item.listingId),
            status,
            reason:
              status === 'ready'
                ? null
                : status === 'out_of_stock'
                  ? 'Sold out for today.'
                  : 'This dish is not available right now.',
          };
        });
        const storeClosed = cook?.store_status === 'paused';
        const status = storeClosed
          ? 'store_closed'
          : (itemStatuses.find(item => item.status !== 'ready')?.status ?? 'ready');
        return {
          cookId,
          restaurantName: displayName(cook),
          restaurantImage: cook?.profile_image ?? null,
          status,
          message: storeClosed ? 'This kitchen is paused right now.' : null,
          items: itemStatuses,
        };
      }),
    });
  }
  if (method === 'POST' && pathname === '/api/orders') {
    return json({ success: true, orders: placeOrder(body) }, 201);
  }
  if (method === 'GET' && pathname === '/api/orders') return json(rows('orders'));
  if ((found = match(/^\/api\/orders\/([^/]+)\/status$/)) && method === 'PATCH') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const status = String(body.status ?? order.status);
    if (status === 'completed') completeOrder(order, 'status');
    else if (status === 'cancelled')
      cancelOrder(order, demoOrdersAsCustomer(order) ? 'customer' : 'cook', text(body.reason));
    else {
      order.status = status;
      if (status === 'confirmed') acceptPayment(order);
      if (status === 'ready') {
        const customer = customerOfOrder(order);
        const listing = listingById(order.listing_id);
        if (customer?.user_id) {
          pushNotification({
            user_id: customer.user_id,
            recipient_role: 'customer',
            type: 'order_ready',
            title: 'Order ready',
            body: `Your ${String(listing?.title ?? 'order')} is ready for pickup.`,
            data: { orderId: order.id, order_id: order.id },
          });
        }
      }
    }
    return json({ success: true, order, directPayment: true });
  }
  if ((found = match(/^\/api\/orders\/([^/]+)\/pickup-handoff$/)) && method === 'GET') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const handoff = handoffFor(order.id);
    return json({
      handoff: {
        code: handoff.code,
        canRegenerate: handoff.can_regenerate === true && !handoff.verified_at,
      },
    });
  }
  if ((found = match(/^\/api\/orders\/([^/]+)\/pickup-handoff\/([^/]+)$/)) && method === 'POST') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const handoff = handoffFor(order.id);
    const action = found[2];
    if (action === 'regenerate') {
      handoff.code = randomCode();
      handoff.can_regenerate = false;
      return json({ success: true, code: handoff.code });
    }
    if (action === 'verify') {
      if (String(body.code ?? '').trim() !== String(handoff.code)) {
        return badRequest('That code does not match. Ask the buyer to show their pickup code.');
      }
      completeOrder(order, 'pin');
      return json({ success: true, order });
    }
    if (action === 'exception') {
      handoff.exception_reason = text(body.reason);
      completeOrder(order, 'exception');
      return json({ success: true, order });
    }
    return json({ success: true });
  }
  if ((found = match(/^\/api\/orders\/([^/]+)\/pickup-coordination$/)) && method === 'GET') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const cook = cookOfOrder(order);
    const customer = customerOfOrder(order);
    const demoIsBuyer = demoOrdersAsCustomer(order);
    const contact = demoIsBuyer ? cook : customer;
    const sender = demoIsBuyer ? customer : cook;
    return json({
      pickupPoint: { name: displayName(cook), address: areaAddress(cook) || 'Kuala Lumpur' },
      contact: { name: personName(contact), phoneNumber: text(contact?.phone_number) },
      sender: { name: personName(sender), role: demoIsBuyer ? 'buyer' : 'cook' },
    });
  }
  if ((found = match(/^\/api\/orders\/([^/]+)\/refund-request$/))) {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const policy = refundPolicy(order);
    if (method === 'GET') return json({ request: refundView(refundFor(order.id)), policy });
    if (refundFor(order.id))
      return json({ error: 'A refund request already exists for this order.' }, 409);
    if (!policy.eligible) return badRequest('The refund request window for this order has closed.');
    const request: MockRow = {
      id: nextMockId(),
      order_id: order.id,
      reason_code: body.reasonCode ?? 'other',
      reason_details: text(body.reasonDetails) ?? '',
      evidence_url: body.imageBase64
        ? `data:${String(body.contentType ?? 'image/jpeg')};base64,${String(body.imageBase64)}`
        : null,
      status: 'pending',
      decision_note: null,
      source: 'customer',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    rows('refund_requests').push(request);
    return json({ request: refundView(request), policy }, 201);
  }
  if ((found = match(/^\/api\/orders\/([^/]+)\/proof$/)) && method === 'POST') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const proofUrl = body.imageBase64
      ? `data:${String(body.contentType ?? 'image/jpeg')};base64,${String(body.imageBase64)}`
      : SAMPLE_PHOTO_URL;
    order.proof_of_prep_url = proofUrl;
    return json({ success: true, proofUrl });
  }

  // Direct payments -------------------------------------------------------
  if ((found = match(/^\/api\/direct-payments\/settings\/([^/]+)$/)) && method === 'GET') {
    const settings = rows('cook_payment_settings').find(item => item.cook_id === found?.[1]);
    return json({
      settings: settings ?? null,
      notice: 'You pay the cook directly. Chefin does not hold this payment.',
    });
  }
  if (pathname === '/api/direct-payments/settings' && method !== 'GET') {
    const table = rows('cook_payment_settings');
    let settings = table.find(item => item.cook_id === DEMO_PROFILE_ID);
    if (!settings) {
      settings = { cook_id: DEMO_PROFILE_ID };
      table.push(settings);
    }
    Object.assign(settings, {
      qr_enabled: body.qrEnabled !== false,
      collection_enabled: body.collectionEnabled !== false,
      recipient_name: text(body.recipientName) ?? settings.recipient_name ?? null,
      qr_image: body.qrImage ?? null,
      updated_at: nowIso(),
    });
    return json({ success: true, settings });
  }
  if ((found = match(/^\/api\/direct-payments\/orders\/([^/]+)$/)) && method === 'GET') {
    const payment = paymentView(found[1]);
    if (!payment) return notFound('Payment not found.');
    return json({
      payment,
      notice: 'You pay the cook directly. Chefin does not hold this payment.',
    });
  }
  if ((found = match(/^\/api\/direct-payments\/orders\/([^/]+)\/([^/]+)$/)) && method === 'POST') {
    const order = orderById(found[1]);
    if (!order) return notFound('Order not found.');
    const payment = ensurePayment(order);
    const action = found[2];
    if (action === 'accept') {
      acceptPayment(order);
      if (order.status === 'pending') order.status = 'confirmed';
    } else if (action === 'claim') {
      payment.state = 'verification_pending';
      payment.reference = text(body.reference) || 'DUITNOW-12345';
    } else if (action === 'confirm') {
      confirmPayment(order);
    } else if (action === 'renew') {
      payment.deadline = minutesFromNow(10);
      if (payment.state === 'expired') payment.state = 'awaiting_payment';
    } else if (action === 'decline' || action === 'reject') {
      cancelOrder(order, 'cook', text(body.reason) ?? 'Declined by the cook.');
    } else if (action === 'quote-delivery') {
      return json({
        quotationId: `Q-${shortId(nextMockId())}`,
        fee: 8,
        message: 'Lalamove motorcycle, about 45 minutes.',
      });
    } else if (action === 'book-delivery') {
      bookDelivery(order);
      return json({ success: true, booked: true, payment: paymentView(String(order.id)) });
    }
    return json({ success: true, payment: paymentView(String(order.id)) });
  }

  // Verification (admin tools) -------------------------------------------
  if (method === 'POST' && pathname === '/api/verification/review') {
    const document = rows('verification_documents').find(row => row.id === body.documentId);
    if (document) {
      document.status = body.status ?? body.decision ?? document.status;
      document.reviewer_note = text(body.note ?? body.reviewerNote);
      document.reviewed_at = nowIso();
    }
    return json({ success: true });
  }
  if (match(/^\/api\/verification\/document\/[^/]+\/file$/) && method === 'GET') {
    return json({ fileUrl: SAMPLE_DOCUMENT_URL });
  }

  // Admin -----------------------------------------------------------------
  if (pathname.startsWith('/api/admin')) {
    const handled = handleAdmin(method, pathname, url, body);
    if (handled) return handled;
  }

  // No handler: a read gets a visible 404 so the gap shows up on screen and in
  // the console; a write still succeeds so a demo action never dead-ends.
  console.warn(`[mocks] No sample handler for ${method} ${pathname}`);
  if (method === 'GET') return json({ error: `No sample data for ${method} ${pathname}.` }, 404);
  return json({ success: true });
};

export const handleMockRequest = async (
  input: string,
  init?: RequestInit
): Promise<MockResponse> => {
  // Screens build URLs from EXPO_PUBLIC_API_URL, which may be unset ("undefined/api/x")
  // or a LAN address. Only the path from `/api/` onwards matters here.
  const apiIndex = input.indexOf('/api/');
  const target = apiIndex >= 0 ? input.slice(apiIndex) : input;
  const url = new URL(target, 'http://127.0.0.1:8000');
  const pathname = url.pathname.replace(/\/$/, '') || '/';
  return handle(String(init?.method ?? 'GET').toUpperCase(), pathname, url, readBody(init));
};
