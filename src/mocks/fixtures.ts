import { MockDb, type MockRow } from '@/src/mocks/db';
import { FOOD_SAFETY_WAIVER_VERSION } from '@/src/constants/foodSafetyWaiver';

export const DEMO_USER_ID = '11111111-1111-4111-8111-111111111111';
export const DEMO_PROFILE_ID = '22222222-2222-4222-8222-222222222222';
export const DANIEL_USER_ID = '11111111-1111-4111-8111-111111111112';
export const DANIEL_PROFILE_ID = '22222222-2222-4222-8222-222222222223';
export const MEI_PROFILE_ID = '33333333-3333-4333-8333-333333333333';
export const PAKDIN_PROFILE_ID = '44444444-4444-4444-8444-444444444444';
export const SITI_PROFILE_ID = '55555555-5555-4555-8555-555555555555';

export const NASI_LEMAK_ID = '66666666-6666-4666-8666-666666666661';
export const AYAM_ID = '66666666-6666-4666-8666-666666666662';
export const WONTON_ID = '66666666-6666-4666-8666-666666666663';
export const SATAY_ID = '66666666-6666-4666-8666-666666666664';
export const KUIH_ID = '66666666-6666-4666-8666-666666666665';

/** Daniel's pending order at Aisha's Kitchen (the demo cook's incoming order). */
export const INCOMING_ORDER_ID = '77777777-7777-4777-8777-777777777771';
/** Aisha's confirmed order at Mei's Noodles (the demo customer's active order). */
export const ACTIVE_ORDER_ID = '77777777-7777-4777-8777-777777777772';
/** Aisha's completed order at Siti's Sweets, inside the refund window. */
export const COMPLETED_ORDER_ID = '77777777-7777-4777-8777-777777777773';
/** Aisha's order at Pak Din's Grill that is ready for pickup (shows the pickup PIN). */
export const READY_ORDER_ID = '77777777-7777-4777-8777-777777777778';
/** Daniel's orders at Aisha's Kitchen in each cook-side tab. */
export const COOK_CONFIRMED_ORDER_ID = '77777777-7777-4777-8777-777777777774';
export const COOK_READY_ORDER_ID = '77777777-7777-4777-8777-777777777775';
export const COOK_COMPLETED_ORDER_ID = '77777777-7777-4777-8777-777777777776';
export const COOK_UNREVIEWED_ORDER_ID = '77777777-7777-4777-8777-777777777777';

export const SPICE_GROUP_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
export const MILD_OPTION_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
export const EXTRA_SAMBAL_OPTION_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';
export const WEEKDAY_LUNCH_SCHEDULE_ID = '14141414-1414-4141-8141-141414141411';

/** Customers may ask for a refund review this long after an order completes. */
export const REFUND_WINDOW_MINUTES = 120;

const FOOD = {
  nasi: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80',
  ayam: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=80',
  wonton:
    'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=800&q=80',
  satay:
    'https://images.unsplash.com/photo-1529563021893-cc83c992d75d?auto=format&fit=crop&w=800&q=80',
  kuih: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=800&q=80',
  aisha:
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80',
  mei: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=400&q=80',
  pakdin:
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
  siti: 'https://images.unsplash.com/photo-1548142813-c348350df52b?auto=format&fit=crop&w=400&q=80',
};

export const malaysiaDateKey = (offsetDays = 0): string => {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const hoursFromNow = (hours: number): string =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

const daysAgo = (days: number, hour = 12): string => {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  date.setUTCHours(hour - 8, 0, 0, 0);
  return date.toISOString();
};

const windowFor = (listingId: string, offsetDays: number): MockRow => {
  const date = malaysiaDateKey(offsetDays);
  return {
    id: `${listingId}-day-${offsetDays}`,
    listing_id: listingId,
    available_date: date,
    start_time: `${date}T00:00:00+08:00`,
    end_time: `${date}T23:59:00+08:00`,
    is_available: true,
    max_orders: 20,
    orders_taken: 1,
  };
};

const profile = (row: MockRow): MockRow => ({
  onboarding_completed: true,
  account_status: 'active',
  suspension_reason: null,
  suspension_ends_at: null,
  is_verified: true,
  verification_tier: 1,
  hosting_type: 'private',
  store_status: 'open',
  store_busy_prep_minutes: 15,
  store_paused_until: null,
  has_food_safety_license: true,
  phone_number: '+60123456789',
  bio: 'Home cooking from a verified Chefin cook.',
  address_flat: null,
  address_property_name: null,
  address_street: 'Jalan Maarof 12',
  address_locality: 'Bangsar',
  address_town: 'Kuala Lumpur',
  address_postcode: '59100',
  address_country: 'Malaysia',
  bank_name: 'Maybank',
  bank_account_name: null,
  bank_account_number: '112233445566',
  free_delivery_threshold: 40,
  created_at: '2026-01-12T02:00:00.000Z',
  updated_at: '2026-10-01T02:00:00.000Z',
  ...row,
});

const dish = (row: MockRow): MockRow => ({
  description: 'Cooked this morning in a home kitchen.',
  dietary_tags: [],
  ingredients: [],
  location: 'Bangsar, Kuala Lumpur',
  status: 'approved',
  is_active: true,
  menu_category: 'Mains',
  created_at: '2026-02-01T02:00:00.000Z',
  ...row,
});

const order = (row: MockRow): MockRow => ({
  customer_note: null,
  selected_options: [],
  fulfillment_type: 'pickup',
  payment_status: 'pending',
  cancelled_by: null,
  cancellation_reason: null,
  cancelled_at: null,
  completed_at: null,
  proof_of_prep_url: null,
  delivery_job_id: null,
  created_at: new Date().toISOString(),
  ...row,
  checkout_id: row.checkout_id ?? row.id,
});

const payment = (row: MockRow): MockRow => ({
  qr_image: null,
  reference: null,
  accepted_at: null,
  deadline: null,
  confirmed_at: null,
  ...row,
});

const mildSelection = [
  {
    groupId: SPICE_GROUP_ID,
    groupName: 'Spice level',
    options: [{ optionId: MILD_OPTION_ID, optionName: 'Mild', priceDelta: 0 }],
  },
];

const extraSambalSelection = [
  {
    groupId: SPICE_GROUP_ID,
    groupName: 'Spice level',
    options: [{ optionId: EXTRA_SAMBAL_OPTION_ID, optionName: 'Extra sambal', priceDelta: 2 }],
  },
];

export const createMockTables = (): Record<string, MockRow[]> => {
  const today = malaysiaDateKey(0);
  const profiles: MockRow[] = [
    profile({
      id: DEMO_PROFILE_ID,
      user_id: DEMO_USER_ID,
      full_name: 'Aisha Rahman',
      restaurant_name: "Aisha's Kitchen",
      profile_image: FOOD.aisha,
      bio: 'Nasi lemak and ayam goreng from a home kitchen in Bangsar.',
      bank_account_name: 'Aisha Rahman',
    }),
    profile({
      id: DANIEL_PROFILE_ID,
      user_id: DANIEL_USER_ID,
      full_name: 'Daniel Lim',
      restaurant_name: null,
      profile_image: null,
      bio: null,
      hosting_type: null,
      has_food_safety_license: false,
      phone_number: '+60198765432',
      address_street: 'Jalan Kiara 3',
      address_locality: 'Mont Kiara',
      address_postcode: '50480',
      bank_name: null,
      bank_account_number: null,
      verification_tier: 0,
    }),
    profile({
      id: MEI_PROFILE_ID,
      user_id: '11111111-1111-4111-8111-111111111113',
      full_name: 'Mei Tan',
      restaurant_name: "Mei's Noodles",
      profile_image: FOOD.mei,
      bio: 'Family wonton noodles, made to order.',
      phone_number: '+60122223333',
      address_street: 'Jalan SS2/24',
      address_locality: 'Petaling Jaya',
      address_town: 'Selangor',
      address_postcode: '47300',
      bank_account_name: 'Tan Mei Ling',
    }),
    profile({
      id: PAKDIN_PROFILE_ID,
      user_id: '11111111-1111-4111-8111-111111111114',
      full_name: 'Pak Din',
      restaurant_name: "Pak Din's Grill",
      profile_image: FOOD.pakdin,
      bio: 'Satay and grilled chicken, weekends and weeknights.',
      phone_number: '+60133334444',
      address_street: 'Jalan Plumbum 7/101',
      address_locality: 'Shah Alam',
      address_town: 'Selangor',
      address_postcode: '40000',
      bank_account_name: 'Shamsudin Ahmad',
    }),
    profile({
      id: SITI_PROFILE_ID,
      user_id: '11111111-1111-4111-8111-111111111115',
      full_name: 'Siti Aminah',
      restaurant_name: "Siti's Sweets",
      profile_image: FOOD.siti,
      bio: 'Kuih and cakes baked the same day.',
      phone_number: '+60144445555',
      address_street: 'Jalan Ampang Utama 1',
      address_locality: 'Ampang',
      address_town: 'Selangor',
      address_postcode: '68000',
      bank_account_name: 'Siti Aminah Yusof',
    }),
  ];

  const listings: MockRow[] = [
    dish({
      id: NASI_LEMAK_ID,
      cook_id: DEMO_PROFILE_ID,
      title: 'Nasi lemak ayam',
      description: 'Coconut rice, sambal, egg, peanuts, and fried chicken.',
      price: 14,
      image_url: FOOD.nasi,
      cuisine: 'Malay',
      ingredients: ['coconut rice', 'sambal', 'chicken', 'egg'],
    }),
    dish({
      id: AYAM_ID,
      cook_id: DEMO_PROFILE_ID,
      title: 'Ayam goreng berempah',
      description: 'Spiced fried chicken with rice.',
      price: 12,
      image_url: FOOD.ayam,
      cuisine: 'Malay',
    }),
    dish({
      id: WONTON_ID,
      cook_id: MEI_PROFILE_ID,
      title: 'Wonton mee',
      description: 'Springy noodles, char siu, and shrimp wontons.',
      price: 13,
      image_url: FOOD.wonton,
      cuisine: 'Chinese',
      location: 'Petaling Jaya',
    }),
    dish({
      id: SATAY_ID,
      cook_id: PAKDIN_PROFILE_ID,
      title: 'Chicken satay (10 sticks)',
      description: 'Grilled chicken satay with peanut sauce.',
      price: 16,
      image_url: FOOD.satay,
      cuisine: 'Malay',
      location: 'Shah Alam',
    }),
    dish({
      id: KUIH_ID,
      cook_id: SITI_PROFILE_ID,
      title: 'Kuih lapis box',
      description: 'A box of steamed layer cake.',
      price: 18,
      image_url: FOOD.kuih,
      cuisine: 'Malay',
      menu_category: 'Dessert',
      location: 'Ampang',
    }),
  ];

  const reviews: MockRow[] = [
    {
      id: '88888888-8888-4888-8888-888888888881',
      customer_id: DANIEL_PROFILE_ID,
      listing_id: NASI_LEMAK_ID,
      order_id: null,
      rating: 5,
      comment: 'Sambal was excellent.',
      created_at: '2026-09-02T04:00:00.000Z',
    },
    {
      id: '88888888-8888-4888-8888-888888888882',
      customer_id: DANIEL_PROFILE_ID,
      listing_id: WONTON_ID,
      order_id: null,
      rating: 4,
      comment: 'Noodles were springy.',
      created_at: '2026-09-04T04:00:00.000Z',
    },
    {
      id: '88888888-8888-4888-8888-888888888883',
      customer_id: DEMO_PROFILE_ID,
      listing_id: KUIH_ID,
      order_id: COMPLETED_ORDER_ID,
      rating: 5,
      comment: 'Fresh and not too sweet.',
      created_at: hoursFromNow(-1),
    },
    {
      id: '88888888-8888-4888-8888-888888888884',
      customer_id: DANIEL_PROFILE_ID,
      listing_id: SATAY_ID,
      order_id: null,
      rating: 5,
      comment: 'Peanut sauce was rich.',
      created_at: '2026-08-18T04:00:00.000Z',
    },
    {
      id: '88888888-8888-4888-8888-888888888885',
      customer_id: DANIEL_PROFILE_ID,
      listing_id: NASI_LEMAK_ID,
      order_id: COOK_COMPLETED_ORDER_ID,
      rating: 5,
      comment: 'Generous portion and still warm at pickup.',
      created_at: daysAgo(3, 14),
    },
  ];

  const pickupSoon = hoursFromNow(2);
  const pickupEnd = hoursFromNow(2.5);
  const orders: MockRow[] = [
    order({
      id: INCOMING_ORDER_ID,
      customer_id: DANIEL_PROFILE_ID,
      listing_id: NASI_LEMAK_ID,
      quantity: 2,
      total_price: 28,
      scheduled_date: today,
      pickup_time: pickupSoon,
      pickup_window_end: pickupEnd,
      customer_note: 'Less spicy if possible.',
      selected_options: mildSelection,
      status: 'pending',
    }),
    order({
      id: ACTIVE_ORDER_ID,
      customer_id: DEMO_PROFILE_ID,
      listing_id: WONTON_ID,
      quantity: 1,
      total_price: 13,
      scheduled_date: today,
      pickup_time: pickupSoon,
      pickup_window_end: pickupEnd,
      status: 'confirmed',
    }),
    order({
      id: COMPLETED_ORDER_ID,
      customer_id: DEMO_PROFILE_ID,
      listing_id: KUIH_ID,
      quantity: 1,
      total_price: 18,
      scheduled_date: today,
      pickup_time: hoursFromNow(-2),
      pickup_window_end: hoursFromNow(-1.5),
      status: 'completed',
      payment_status: 'paid',
      completed_at: hoursFromNow(-1.5),
      created_at: hoursFromNow(-4),
    }),
    order({
      id: READY_ORDER_ID,
      customer_id: DEMO_PROFILE_ID,
      listing_id: SATAY_ID,
      quantity: 1,
      total_price: 16,
      scheduled_date: today,
      pickup_time: hoursFromNow(1),
      pickup_window_end: hoursFromNow(1.5),
      status: 'ready',
      payment_status: 'paid',
      created_at: hoursFromNow(-2),
    }),
    order({
      id: COOK_CONFIRMED_ORDER_ID,
      customer_id: DANIEL_PROFILE_ID,
      listing_id: AYAM_ID,
      quantity: 1,
      total_price: 12,
      scheduled_date: today,
      pickup_time: hoursFromNow(3),
      pickup_window_end: hoursFromNow(3.5),
      customer_note: 'Extra rice if you can.',
      status: 'confirmed',
      created_at: hoursFromNow(-1),
    }),
    order({
      id: COOK_READY_ORDER_ID,
      customer_id: DANIEL_PROFILE_ID,
      listing_id: NASI_LEMAK_ID,
      quantity: 1,
      total_price: 14,
      scheduled_date: today,
      pickup_time: hoursFromNow(1),
      pickup_window_end: hoursFromNow(1.5),
      selected_options: mildSelection,
      status: 'ready',
      payment_status: 'paid',
      created_at: hoursFromNow(-3),
    }),
    order({
      id: COOK_COMPLETED_ORDER_ID,
      customer_id: DANIEL_PROFILE_ID,
      listing_id: NASI_LEMAK_ID,
      quantity: 2,
      total_price: 32,
      scheduled_date: malaysiaDateKey(-3),
      pickup_time: daysAgo(3, 12),
      pickup_window_end: daysAgo(3, 13),
      selected_options: extraSambalSelection,
      status: 'completed',
      payment_status: 'paid',
      completed_at: daysAgo(3, 13),
      created_at: daysAgo(3, 9),
    }),
    order({
      id: COOK_UNREVIEWED_ORDER_ID,
      customer_id: DANIEL_PROFILE_ID,
      listing_id: AYAM_ID,
      quantity: 1,
      total_price: 12,
      scheduled_date: malaysiaDateKey(-6),
      pickup_time: daysAgo(6, 18),
      pickup_window_end: daysAgo(6, 19),
      status: 'completed',
      payment_status: 'paid',
      completed_at: daysAgo(6, 19),
      created_at: daysAgo(6, 15),
    }),
  ];

  const directPayments: MockRow[] = [
    payment({
      order_id: INCOMING_ORDER_ID,
      method: 'cook_qr',
      state: 'awaiting_acceptance',
      amount: 28,
      recipient_name: 'Aisha Rahman',
      qr_image: FOOD.nasi,
    }),
    payment({
      order_id: ACTIVE_ORDER_ID,
      method: 'pay_on_collection',
      state: 'due_on_collection',
      amount: 13,
      recipient_name: 'Mei Tan',
      accepted_at: hoursFromNow(-0.5),
    }),
    payment({
      order_id: COMPLETED_ORDER_ID,
      method: 'pay_on_collection',
      state: 'confirmed',
      amount: 18,
      recipient_name: 'Siti Aminah',
      accepted_at: hoursFromNow(-3.5),
      confirmed_at: hoursFromNow(-1.5),
    }),
    payment({
      order_id: READY_ORDER_ID,
      method: 'cook_qr',
      state: 'confirmed',
      amount: 16,
      recipient_name: 'Pak Din',
      qr_image: FOOD.satay,
      reference: 'DUITNOW-77410',
      accepted_at: hoursFromNow(-1.75),
      confirmed_at: hoursFromNow(-1.5),
    }),
    payment({
      order_id: COOK_CONFIRMED_ORDER_ID,
      method: 'pay_on_collection',
      state: 'due_on_collection',
      amount: 12,
      recipient_name: 'Aisha Rahman',
      accepted_at: hoursFromNow(-0.75),
    }),
    payment({
      order_id: COOK_READY_ORDER_ID,
      method: 'cook_qr',
      state: 'confirmed',
      amount: 14,
      recipient_name: 'Aisha Rahman',
      qr_image: FOOD.nasi,
      reference: 'DUITNOW-48213',
      accepted_at: hoursFromNow(-2.5),
      confirmed_at: hoursFromNow(-2),
    }),
    payment({
      order_id: COOK_COMPLETED_ORDER_ID,
      method: 'cook_qr',
      state: 'confirmed',
      amount: 32,
      recipient_name: 'Aisha Rahman',
      qr_image: FOOD.nasi,
      reference: 'DUITNOW-31977',
      accepted_at: daysAgo(3, 9),
      confirmed_at: daysAgo(3, 10),
    }),
    payment({
      order_id: COOK_UNREVIEWED_ORDER_ID,
      method: 'pay_on_collection',
      state: 'confirmed',
      amount: 12,
      recipient_name: 'Aisha Rahman',
      accepted_at: daysAgo(6, 15),
      confirmed_at: daysAgo(6, 19),
    }),
  ];

  return {
    profiles,
    listings,
    reviews,
    orders,
    delivery_jobs: [],
    notifications: [
      {
        id: '99999999-9999-4999-8999-999999999991',
        user_id: DEMO_USER_ID,
        recipient_role: 'cook',
        type: 'new_order',
        title: 'New order',
        body: 'Daniel ordered 2 nasi lemak ayam.',
        data: { orderId: INCOMING_ORDER_ID, order_id: INCOMING_ORDER_ID },
        read: false,
        created_at: new Date().toISOString(),
      },
      {
        id: '99999999-9999-4999-8999-999999999992',
        user_id: DEMO_USER_ID,
        recipient_role: 'customer',
        type: 'order_confirmed',
        title: 'Order confirmed',
        body: 'Mei accepted your wonton mee.',
        data: { orderId: ACTIVE_ORDER_ID, order_id: ACTIVE_ORDER_ID },
        read: false,
        created_at: hoursFromNow(-0.5),
      },
      {
        id: '99999999-9999-4999-8999-999999999993',
        user_id: DEMO_USER_ID,
        recipient_role: 'customer',
        type: 'order_ready',
        title: 'Order ready',
        body: "Your chicken satay is ready for pickup at Pak Din's Grill.",
        data: { orderId: READY_ORDER_ID, order_id: READY_ORDER_ID },
        read: false,
        created_at: hoursFromNow(-0.25),
      },
    ],
    favourites: [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        user_id: DEMO_USER_ID,
        cook_profile_id: MEI_PROFILE_ID,
        restaurant_name: "Mei's Noodles",
        image_url: FOOD.mei,
        chef_name: 'Mei Tan',
        rating: '4.0',
        review_count: 1,
        created_at: '2026-09-01T02:00:00.000Z',
      },
    ],
    availability: listings.flatMap(listing => [
      windowFor(String(listing.id), 0),
      windowFor(String(listing.id), 1),
    ]),
    listing_availability_settings: listings.map(listing => ({
      listing_id: listing.id,
      enabled: true,
      available_today: true,
      daily_stock_limit: 20,
      selling_schedule_id: listing.id === AYAM_ID ? WEEKDAY_LUNCH_SCHEDULE_ID : null,
    })),
    selling_schedules: [
      {
        id: WEEKDAY_LUNCH_SCHEDULE_ID,
        cook_id: DEMO_PROFILE_ID,
        name: 'Weekday lunch',
        specific_dates: false,
        starts_on: null,
        ends_on: null,
        windows: [1, 2, 3, 4, 5].map(isoWeekday => ({
          id: `${WEEKDAY_LUNCH_SCHEDULE_ID}-${isoWeekday}`,
          isoWeekday,
          allDay: false,
          opensAt: '11:00',
          closesAt: '14:00',
        })),
        created_at: '2026-03-01T02:00:00.000Z',
      },
    ],
    special_hours: [],
    cook_applications: [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        user_id: DEMO_USER_ID,
        status: 'approved',
        identity_status: 'approved',
        compliance_status: 'approved',
        citizenship_type: 'citizen',
        submitted_at: '2026-01-10T02:00:00.000Z',
        reviewer_note: null,
        reverification_due_at: null,
        reverification_identity_submitted_at: null,
        reverification_food_submitted_at: null,
        reverification_food_skipped_at: null,
      },
    ],
    user_roles: [
      { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', user_id: DEMO_USER_ID, role: 'cook' },
      { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2', user_id: DEMO_USER_ID, role: 'customer' },
      { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3', user_id: DEMO_USER_ID, role: 'admin' },
      { id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4', user_id: DANIEL_USER_ID, role: 'customer' },
    ],
    cook_payment_settings: [
      DEMO_PROFILE_ID,
      MEI_PROFILE_ID,
      PAKDIN_PROFILE_ID,
      SITI_PROFILE_ID,
    ].map(cookId => ({
      cook_id: cookId,
      qr_enabled: true,
      collection_enabled: true,
      recipient_name: profiles.find(item => item.id === cookId)?.full_name,
      qr_image: FOOD.nasi,
    })),
    direct_payments: directPayments,
    pickup_handoffs: [],
    refund_requests: [],
    reports: [],
    order_disputes: [],
    customer_reviews: [
      {
        id: '15151515-1515-4151-8151-151515151511',
        order_id: COOK_COMPLETED_ORDER_ID,
        cook_id: DEMO_PROFILE_ID,
        customer_id: DANIEL_PROFILE_ID,
        punctuality_rating: 5,
        communication_rating: 4,
        handover_rating: 5,
        tags: ['on_time', 'clear_communication'],
        comment: 'Arrived on time and was friendly at the door.',
        created_at: daysAgo(3, 14),
      },
      {
        id: '15151515-1515-4151-8151-151515151512',
        order_id: COMPLETED_ORDER_ID,
        cook_id: SITI_PROFILE_ID,
        customer_id: DEMO_PROFILE_ID,
        punctuality_rating: 5,
        communication_rating: 5,
        handover_rating: 4,
        tags: ['on_time'],
        comment: 'Punctual and polite.',
        created_at: hoursFromNow(-1),
      },
    ],
    customer_location_preferences: [
      {
        user_id: DEMO_USER_ID,
        label: 'Bangsar, Kuala Lumpur',
        latitude: 3.129,
        longitude: 101.684,
        source: 'manual',
        prompted_at: '2026-10-01T02:00:00.000Z',
        consented_at: '2026-10-01T02:00:00.000Z',
        updated_at: '2026-10-01T02:00:00.000Z',
      },
    ],
    customer_delivery_addresses: [],
    menu_option_groups: [
      {
        id: SPICE_GROUP_ID,
        cook_id: DEMO_PROFILE_ID,
        name: 'Spice level',
        selection_type: 'single',
        min_select: 1,
        max_select: 1,
        is_active: true,
        archived_at: null,
        created_at: '2026-02-01T02:00:00.000Z',
      },
    ],
    menu_options: [
      {
        id: MILD_OPTION_ID,
        group_id: SPICE_GROUP_ID,
        name: 'Mild',
        price_delta: 0,
        is_available: true,
        availability_status: 'in_stock',
        sort_order: 1,
        archived_at: null,
      },
      {
        id: EXTRA_SAMBAL_OPTION_ID,
        group_id: SPICE_GROUP_ID,
        name: 'Extra sambal',
        price_delta: 2,
        is_available: true,
        availability_status: 'in_stock',
        sort_order: 2,
        archived_at: null,
      },
    ],
    listing_option_groups: [
      {
        id: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
        group_id: SPICE_GROUP_ID,
        listing_id: NASI_LEMAK_ID,
        sort_order: 1,
      },
    ],
    verification_documents: [
      {
        id: '12121212-1212-4212-8212-121212121212',
        user_id: DEMO_USER_ID,
        doc_type: 'food_handler_certificate',
        status: 'approved',
        storage_path: 'mock/food-handler-certificate.pdf',
        reviewer_note: null,
        submitted_at: '2026-01-10T02:00:00.000Z',
        reviewed_at: '2026-01-11T02:00:00.000Z',
      },
      {
        id: '12121212-1212-4212-8212-121212121213',
        user_id: DEMO_USER_ID,
        doc_type: 'fosim_registration',
        status: 'approved',
        storage_path: 'mock/fosim-registration.pdf',
        reviewer_note: null,
        submitted_at: '2026-01-10T02:00:00.000Z',
        reviewed_at: '2026-01-11T02:00:00.000Z',
      },
    ],
    cook_compliance_acceptances: [
      {
        id: '16161616-1616-4161-8161-161616161611',
        user_id: DEMO_USER_ID,
        clause_version: FOOD_SAFETY_WAIVER_VERSION,
        source: 'start_restaurant',
        accepted_at: '2026-01-10T02:00:00.000Z',
        created_at: '2026-01-10T02:00:00.000Z',
      },
    ],
    restaurant_opening_hours: [1, 2, 3, 4, 5, 6, 7].map(day => ({
      id: `13131313-1313-4131-8131-13131313113${day}`,
      cook_id: DEMO_PROFILE_ID,
      iso_weekday: day,
      opens_at: '08:00',
      closes_at: '22:00',
      enabled: true,
    })),
  };
};

export const mockDb = new MockDb(createMockTables());

export const resetMockDb = (): void => {
  mockDb.tables = createMockTables();
};
