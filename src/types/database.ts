export type UserRole = 'customer' | 'rider' | 'admin';

export type BookingStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REJECTED';

export type RiderApprovalStatus = 'pending' | 'approved' | 'rejected' | 'blocked';
export type ParcelSizeCode = 'small' | 'medium' | 'large';
export type PricingMode = 'tbd_by_client' | 'fixed_zone' | 'distance_based';
export type PassValidityMode = 'end_of_day_ist' | 'rolling_24h';
export type PassType = 'customer' | 'rider';
export type TransactionStatus = 'pending' | 'verified' | 'rejected';

export interface ServiceArea {
  id: string;
  name: string;
  code: string;
  mandal: string;
  district: string;
  center_lat: number | null;
  center_lng: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface ParcelSize {
  id: string;
  code: ParcelSizeCode;
  label: string;
  description: string;
  max_weight_note: string;
  extra_charge: number;
  is_enabled: boolean;
  sort_order: number;
}

export interface PricingSettings {
  id: number;
  app_name: string;
  customer_daily_pass_price: number;
  rider_daily_pass_price: number;
  free_customer_bookings_per_day: number;
  pass_validity_mode: PassValidityMode;
  pricing_mode: PricingMode;
  base_delivery_fare: number;
  per_km_fare: number;
  fixed_zone_fare: number;
  dispatch_timeout_minutes: number;
  cancellation_window_minutes: number;
  otp_expiry_minutes: number;
  otp_max_attempts: number;
  upi_id: string;
  upi_payee_name: string;
  upi_instructions: string;
  enable_live_payments: boolean;
  service_hours_text: string;
  support_phone: string;
  updated_at?: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  role: UserRole;
  is_active: boolean;
  preferred_language: 'en' | 'te';
  created_at: string;
}

export interface RiderProfile {
  user_id: string;
  vehicle_number: string;
  vehicle_type: string;
  service_area_id: string | null;
  id_document_path: string | null;
  approval_status: RiderApprovalStatus;
  rejection_reason: string | null;
  is_online: boolean;
  approved_at: string | null;
  created_at: string;
}

export interface RiderWithProfile extends RiderProfile {
  profiles?: Pick<UserProfile, 'id' | 'full_name' | 'phone' | 'email'>;
  service_areas?: Pick<ServiceArea, 'id' | 'name'> | null;
}

export interface PassTransaction {
  id: string;
  user_id: string;
  pass_type: PassType;
  amount: number;
  payment_method: 'manual_upi' | 'razorpay';
  utr_number: string;
  gateway_payment_id: string | null;
  status: TransactionStatus;
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  profiles?: Pick<UserProfile, 'full_name' | 'phone' | 'email'>;
}

export interface ActivePass {
  id: string;
  user_id: string;
  pass_type: PassType;
  starts_at: string;
  expires_at: string;
  status: 'active' | 'expired' | 'revoked';
  source_transaction_id: string | null;
}

export interface PassSummary {
  has_active_pass: boolean;
  active_pass: {
    id: string;
    starts_at: string;
    expires_at: string;
  } | null;
  pending_transaction: {
    id: string;
    utr_number: string;
    amount: number;
    created_at: string;
  } | null;
  pass_price: number;
  bookings_today: number;
  free_bookings_per_day: number;
}

export interface Booking {
  id: string;
  booking_code: string;
  customer_id: string;
  rider_id: string | null;
  status: BookingStatus;
  pickup_area_id: string | null;
  pickup_landmark: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  drop_area_id: string | null;
  drop_landmark: string;
  drop_lat: number | null;
  drop_lng: number | null;
  sender_name: string;
  sender_phone: string;
  receiver_name: string;
  receiver_phone: string;
  parcel_size: ParcelSizeCode;
  parcel_description: string;
  delivery_instructions: string | null;
  is_free_daily_booking: boolean;
  platform_pass_fee: number;
  estimated_delivery_fare: number | null;
  pricing_mode_snapshot: PricingMode;
  dispatch_deadline_at: string | null;
  accepted_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  pickup_area?: Pick<ServiceArea, 'id' | 'name'> | null;
  drop_area?: Pick<ServiceArea, 'id' | 'name'> | null;
  customer?: Pick<UserProfile, 'full_name' | 'phone'> | null;
  rider?: Pick<UserProfile, 'full_name' | 'phone'> | null;
}

export interface BookingOtpView {
  otp: string;
  expires_at: string;
  attempts: number;
  max_attempts: number;
  verified_at: string | null;
}

export interface BookingStatusHistoryItem {
  id: string;
  booking_id: string;
  from_status: string | null;
  to_status: string;
  actor_role: string | null;
  note: string | null;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}
