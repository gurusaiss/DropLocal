import type {
  AdminAuditLog,
  Booking,
  BookingOtpView,
  BookingStatus,
  BookingStatusHistoryItem,
  ParcelSize,
  PassSummary,
  PassTransaction,
  PassType,
  PricingSettings,
  RiderApprovalStatus,
  RiderWithProfile,
  ServiceArea,
  UserProfile,
  UserRole,
} from '@/types/database';

const DEMO_STORE_KEY = 'droplocal_demo_store_v1';

export const DEMO_USERS: Record<UserRole, UserProfile> = {
  customer: {
    id: 'demo-customer-1',
    full_name: 'Ramesh Babu',
    phone: '9876543210',
    email: 'customer@droplocal.demo',
    role: 'customer',
    is_active: true,
    preferred_language: 'en',
    created_at: '2026-12-28T09:00:00Z',
  },
  rider: {
    id: 'demo-rider-1',
    full_name: 'Srinivas Rao',
    phone: '9848011223',
    email: 'rider@droplocal.demo',
    role: 'rider',
    is_active: true,
    preferred_language: 'en',
    created_at: '2026-12-27T08:30:00Z',
  },
  admin: {
    id: 'demo-admin-1',
    full_name: 'Elamanchili Operator',
    phone: '9900112233',
    email: 'admin@droplocal.demo',
    role: 'admin',
    is_active: true,
    preferred_language: 'en',
    created_at: '2026-12-20T08:00:00Z',
  },
};

export interface DemoDeletionRequest {
  id: string;
  email: string;
  phone: string | null;
  reason: string | null;
  status: string;
  created_at: string;
}

export interface DemoStore {
  settings: PricingSettings;
  serviceAreas: ServiceArea[];
  parcelSizes: ParcelSize[];
  riders: RiderWithProfile[];
  bookings: Booking[];
  otps: Record<string, BookingOtpView>;
  history: BookingStatusHistoryItem[];
  transactions: PassTransaction[];
  activePasses: { user_id: string; pass_type: PassType; starts_at: string; expires_at: string }[];
  auditLogs: AdminAuditLog[];
  deletionRequests: DemoDeletionRequest[];
}

function makeInitialStore(): DemoStore {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  const hrsFromNow = (h: number) => new Date(now + h * 3600_000).toISOString();

  const areas: ServiceArea[] = [
    { id: 'area-1', name: 'Elamanchili Town', code: 'ELM-TOWN', mandal: 'Elamanchili', district: 'Anakapalli', center_lat: 17.5519, center_lng: 82.8529, is_active: true, sort_order: 1 },
    { id: 'area-2', name: 'Dimili', code: 'ELM-DIMILI', mandal: 'Elamanchili', district: 'Anakapalli', center_lat: 17.53, center_lng: 82.878, is_active: true, sort_order: 2 },
    { id: 'area-3', name: 'Kokkirapalli', code: 'ELM-KOKK', mandal: 'Elamanchili', district: 'Anakapalli', center_lat: 17.568, center_lng: 82.825, is_active: true, sort_order: 3 },
    { id: 'area-4', name: 'Kothali', code: 'ELM-KOTH', mandal: 'Elamanchili', district: 'Anakapalli', center_lat: 17.515, center_lng: 82.842, is_active: true, sort_order: 4 },
    { id: 'area-5', name: 'Pulaparthi', code: 'ELM-PULA', mandal: 'Elamanchili', district: 'Anakapalli', center_lat: 17.575, center_lng: 82.87, is_active: true, sort_order: 5 },
    { id: 'area-6', name: 'Regupalem', code: 'ELM-REGU', mandal: 'Elamanchili', district: 'Anakapalli', center_lat: 17.523, center_lng: 82.815, is_active: true, sort_order: 6 },
    { id: 'area-7', name: 'S. Rayavaram', code: 'SRY-MAIN', mandal: 'S. Rayavaram', district: 'Anakapalli', center_lat: 17.503, center_lng: 82.785, is_active: true, sort_order: 7 },
  ];

  const parcelSizes: ParcelSize[] = [
    { id: 'sz-1', code: 'small', label: 'Small', description: 'Keys, envelopes, documents, chargers', max_weight_note: 'Up to 2 kg (fits in bag)', extra_charge: 0, is_enabled: true, sort_order: 1 },
    { id: 'sz-2', code: 'medium', label: 'Medium', description: 'Standard parcels, clothing bags', max_weight_note: 'Up to 7 kg', extra_charge: 0, is_enabled: true, sort_order: 2 },
    { id: 'sz-3', code: 'large', label: 'Large', description: 'Permitted bulky two-wheeler items', max_weight_note: 'Up to 15 kg (confirm with rider)', extra_charge: 0, is_enabled: true, sort_order: 3 },
  ];

  const settings: PricingSettings = {
    id: 1,
    app_name: 'DropLocal',
    customer_daily_pass_price: 10,
    rider_daily_pass_price: 19,
    free_customer_bookings_per_day: 1,
    pass_validity_mode: 'end_of_day_ist',
    pricing_mode: 'fixed_zone',
    base_delivery_fare: 20,
    per_km_fare: 5,
    fixed_zone_fare: 30,
    dispatch_timeout_minutes: 10,
    cancellation_window_minutes: 10,
    otp_expiry_minutes: 180,
    otp_max_attempts: 5,
    upi_id: 'droplocal.demo@upi',
    upi_payee_name: 'DropLocal Demo (Elamanchili)',
    upi_instructions: 'DEMO MODE: Enter any 6+ digit UTR to test admin verification flow.',
    enable_live_payments: false,
    service_hours_text: 'DEMO MODE · Real fulfilment depends on approved online riders in your area.',
    support_phone: '+919900112233',
  };

  const riders: RiderWithProfile[] = [
    {
      user_id: 'demo-rider-1',
      vehicle_number: 'AP31AB4521',
      vehicle_type: 'Two-Wheeler',
      service_area_id: 'area-1',
      id_document_path: null,
      approval_status: 'approved',
      rejection_reason: null,
      is_online: true,
      approved_at: minsAgo(2880),
      created_at: minsAgo(4320),
      profiles: { id: 'demo-rider-1', full_name: 'Srinivas Rao', phone: '9848011223', email: 'rider@droplocal.demo' },
      service_areas: { id: 'area-1', name: 'Elamanchili Town' },
    },
    {
      user_id: 'demo-rider-2',
      vehicle_number: 'AP31CD8890',
      vehicle_type: 'Two-Wheeler',
      service_area_id: 'area-2',
      id_document_path: null,
      approval_status: 'pending',
      rejection_reason: null,
      is_online: false,
      approved_at: null,
      created_at: minsAgo(180),
      profiles: { id: 'demo-rider-2', full_name: 'Venkatesh K.', phone: '9701234567', email: 'venkat@droplocal.demo' },
      service_areas: { id: 'area-2', name: 'Dimili' },
    },
  ];

  const bookings: Booking[] = [
    {
      id: 'bk-1',
      booking_code: 'DL-DEMO01',
      customer_id: 'demo-customer-1',
      rider_id: null,
      status: 'REQUESTED',
      pickup_area_id: 'area-1',
      pickup_landmark: 'Near RTC Complex, Main Road',
      pickup_lat: 17.5519,
      pickup_lng: 82.8529,
      drop_area_id: 'area-2',
      drop_landmark: 'Opposite Panchayat Office, Dimili',
      drop_lat: 17.53,
      drop_lng: 82.878,
      sender_name: 'Ramesh Babu',
      sender_phone: '9876543210',
      receiver_name: 'Lakshmi Devi',
      receiver_phone: '9123456780',
      parcel_size: 'small',
      parcel_description: 'Forgotten office keys & ID card',
      delivery_instructions: 'Call receiver before arriving',
      is_free_daily_booking: true,
      platform_pass_fee: 0,
      estimated_delivery_fare: 30,
      pricing_mode_snapshot: 'fixed_zone',
      dispatch_deadline_at: minsAgo(3),
      accepted_at: null,
      picked_up_at: null,
      delivered_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: minsAgo(15),
      updated_at: minsAgo(15),
      pickup_area: { id: 'area-1', name: 'Elamanchili Town' },
      drop_area: { id: 'area-2', name: 'Dimili' },
      customer: { full_name: 'Ramesh Babu', phone: '9876543210' },
      rider: null,
    },
    {
      id: 'bk-2',
      booking_code: 'DL-DEMO02',
      customer_id: 'demo-customer-1',
      rider_id: 'demo-rider-1',
      status: 'PICKED_UP',
      pickup_area_id: 'area-1',
      pickup_landmark: 'Near State Bank, Gandhi Nagar',
      pickup_lat: 17.553,
      pickup_lng: 82.854,
      drop_area_id: 'area-3',
      drop_landmark: 'Near Primary School, Kokkirapalli',
      drop_lat: 17.568,
      drop_lng: 82.825,
      sender_name: 'Ramesh Babu',
      sender_phone: '9876543210',
      receiver_name: 'Prasad G.',
      receiver_phone: '9440011223',
      parcel_size: 'medium',
      parcel_description: 'Sealed land & bank documents folder',
      delivery_instructions: 'Keep dry inside bag',
      is_free_daily_booking: false,
      platform_pass_fee: 0,
      estimated_delivery_fare: 30,
      pricing_mode_snapshot: 'fixed_zone',
      dispatch_deadline_at: null,
      accepted_at: minsAgo(40),
      picked_up_at: minsAgo(18),
      delivered_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: minsAgo(55),
      updated_at: minsAgo(18),
      pickup_area: { id: 'area-1', name: 'Elamanchili Town' },
      drop_area: { id: 'area-3', name: 'Kokkirapalli' },
      customer: { full_name: 'Ramesh Babu', phone: '9876543210' },
      rider: { full_name: 'Srinivas Rao', phone: '9848011223' },
    },
    {
      id: 'bk-3',
      booking_code: 'DL-DEMO03',
      customer_id: 'demo-customer-1',
      rider_id: 'demo-rider-1',
      status: 'DELIVERED',
      pickup_area_id: 'area-5',
      pickup_landmark: 'Pulaparthi Bus Stop',
      pickup_lat: 17.575,
      pickup_lng: 82.87,
      drop_area_id: 'area-1',
      drop_landmark: 'Elamanchili Railway Station Road',
      drop_lat: 17.55,
      drop_lng: 82.851,
      sender_name: 'Kiran M.',
      sender_phone: '9988776655',
      receiver_name: 'Ramesh Babu',
      receiver_phone: '9876543210',
      parcel_size: 'small',
      parcel_description: 'Phone charger & medicine slip',
      delivery_instructions: null,
      is_free_daily_booking: true,
      platform_pass_fee: 0,
      estimated_delivery_fare: 30,
      pricing_mode_snapshot: 'fixed_zone',
      dispatch_deadline_at: null,
      accepted_at: minsAgo(300),
      picked_up_at: minsAgo(280),
      delivered_at: minsAgo(255),
      cancelled_at: null,
      cancellation_reason: null,
      created_at: minsAgo(320),
      updated_at: minsAgo(255),
      pickup_area: { id: 'area-5', name: 'Pulaparthi' },
      drop_area: { id: 'area-1', name: 'Elamanchili Town' },
      customer: { full_name: 'Ramesh Babu', phone: '9876543210' },
      rider: { full_name: 'Srinivas Rao', phone: '9848011223' },
    },
  ];

  const otps: Record<string, BookingOtpView> = {
    'bk-1': { otp: '4821', expires_at: hrsFromNow(3), attempts: 0, max_attempts: 5, verified_at: null },
    'bk-2': { otp: '7390', expires_at: hrsFromNow(3), attempts: 0, max_attempts: 5, verified_at: null },
    'bk-3': { otp: '1154', expires_at: hrsFromNow(1), attempts: 1, max_attempts: 5, verified_at: minsAgo(255) },
  };

  const history: BookingStatusHistoryItem[] = [
    { id: 'h-1', booking_id: 'bk-1', from_status: null, to_status: 'REQUESTED', actor_role: 'customer', note: 'Booking placed by customer', created_at: minsAgo(15) },
    { id: 'h-2', booking_id: 'bk-2', from_status: null, to_status: 'REQUESTED', actor_role: 'customer', note: 'Booking placed by customer', created_at: minsAgo(55) },
    { id: 'h-3', booking_id: 'bk-2', from_status: 'REQUESTED', to_status: 'ACCEPTED', actor_role: 'rider', note: 'Booking accepted by rider', created_at: minsAgo(40) },
    { id: 'h-4', booking_id: 'bk-2', from_status: 'ACCEPTED', to_status: 'PICKED_UP', actor_role: 'rider', note: 'Parcel picked up', created_at: minsAgo(18) },
    { id: 'h-5', booking_id: 'bk-3', from_status: 'PICKED_UP', to_status: 'DELIVERED', actor_role: 'rider', note: 'Delivery completed via OTP verification', created_at: minsAgo(255) },
  ];

  const transactions: PassTransaction[] = [
    {
      id: 'tx-1',
      user_id: 'demo-rider-2',
      pass_type: 'rider',
      amount: 19,
      payment_method: 'manual_upi',
      utr_number: '436298765432',
      gateway_payment_id: null,
      status: 'pending',
      verified_by: null,
      verified_at: null,
      rejection_reason: null,
      created_at: minsAgo(45),
      profiles: { full_name: 'Venkatesh K.', phone: '9701234567', email: 'venkat@droplocal.demo' },
    },
    {
      id: 'tx-2',
      user_id: 'demo-rider-1',
      pass_type: 'rider',
      amount: 19,
      payment_method: 'manual_upi',
      utr_number: '436211223344',
      gateway_payment_id: null,
      status: 'verified',
      verified_by: 'demo-admin-1',
      verified_at: minsAgo(360),
      rejection_reason: null,
      created_at: minsAgo(380),
      profiles: { full_name: 'Srinivas Rao', phone: '9848011223', email: 'rider@droplocal.demo' },
    },
  ];

  const activePasses = [
    { user_id: 'demo-rider-1', pass_type: 'rider' as PassType, starts_at: minsAgo(360), expires_at: hrsFromNow(12) },
    { user_id: 'demo-customer-1', pass_type: 'customer' as PassType, starts_at: minsAgo(240), expires_at: hrsFromNow(12) },
  ];

  const auditLogs: AdminAuditLog[] = [
    { id: 'al-1', admin_id: 'demo-admin-1', action: 'verify_pass_payment', entity_type: 'pass_transaction', entity_id: 'tx-2', details: { pass_type: 'rider', amount: 19 }, created_at: minsAgo(360) },
    { id: 'al-2', admin_id: 'demo-admin-1', action: 'review_rider', entity_type: 'rider_profile', entity_id: 'demo-rider-1', details: { status: 'approved' }, created_at: minsAgo(2880) },
  ];

  const deletionRequests: DemoDeletionRequest[] = [
    { id: 'del-1', email: 'olduser@example.com', phone: '9000123456', reason: 'Testing Play Store deletion flow', status: 'pending', created_at: minsAgo(120) },
  ];

  return {
    settings,
    serviceAreas: areas,
    parcelSizes,
    riders,
    bookings,
    otps,
    history,
    transactions,
    activePasses,
    auditLogs,
    deletionRequests,
  };
}

export function loadDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) return JSON.parse(raw) as DemoStore;
  } catch {
    // ignore
  }
  const initial = makeInitialStore();
  saveDemoStore(initial);
  return initial;
}

export function saveDemoStore(store: DemoStore): void {
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export function resetDemoStore(): DemoStore {
  const fresh = makeInitialStore();
  saveDemoStore(fresh);
  return fresh;
}

export function getDemoPassSummary(store: DemoStore, userId: string, passType: PassType): PassSummary {
  const active = store.activePasses.find(
    (p) => p.user_id === userId && p.pass_type === passType && new Date(p.expires_at).getTime() > Date.now(),
  );
  const pending = store.transactions.find(
    (t) => t.user_id === userId && t.pass_type === passType && t.status === 'pending',
  );
  const bookingsToday = store.bookings.filter(
    (b) => b.customer_id === userId && !['CANCELLED', 'REJECTED'].includes(b.status),
  ).length;

  return {
    has_active_pass: Boolean(active),
    active_pass: active
      ? { id: 'demo-pass', starts_at: active.starts_at, expires_at: active.expires_at }
      : null,
    pending_transaction: pending
      ? { id: pending.id, utr_number: pending.utr_number, amount: pending.amount, created_at: pending.created_at }
      : null,
    pass_price:
      passType === 'rider' ? store.settings.rider_daily_pass_price : store.settings.customer_daily_pass_price,
    bookings_today: bookingsToday,
    free_bookings_per_day: store.settings.free_customer_bookings_per_day,
  };
}

export function addDemoHistory(
  store: DemoStore,
  bookingId: string,
  fromStatus: BookingStatus | null,
  toStatus: BookingStatus,
  actorRole: string,
  note: string,
): void {
  store.history.push({
    id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    booking_id: bookingId,
    from_status: fromStatus,
    to_status: toStatus,
    actor_role: actorRole,
    note,
    created_at: new Date().toISOString(),
  });
}

export function demoReviewRider(store: DemoStore, riderId: string, status: RiderApprovalStatus, reason?: string): void {
  const target = store.riders.find((r) => r.user_id === riderId);
  if (!target) return;
  target.approval_status = status;
  target.rejection_reason = reason ?? null;
  if (status !== 'approved') target.is_online = false;
  store.auditLogs.unshift({
    id: `al-${Date.now()}`,
    admin_id: 'demo-admin-1',
    action: 'review_rider',
    entity_type: 'rider_profile',
    entity_id: riderId,
    details: { status, reason },
    created_at: new Date().toISOString(),
  });
  saveDemoStore(store);
}
