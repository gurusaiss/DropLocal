import type { ParcelSize, PricingSettings } from '@/types/database';

/** Haversine distance in kilometers between two coordinates. */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export interface FareEstimate {
  deliveryFare: number | null;
  distanceKm: number | null;
  label: string;
}

/**
 * Computes parcel delivery charge strictly from admin-configured pricing settings.
 * Never invents fares when pricing_mode is `tbd_by_client`.
 */
export function estimateDeliveryFare(
  settings: PricingSettings,
  parcelSize: Pick<ParcelSize, 'extra_charge'> | null | undefined,
  pickupCoords?: { lat: number; lng: number } | null,
  dropCoords?: { lat: number; lng: number } | null,
): FareEstimate {
  const sizeExtra = Number(parcelSize?.extra_charge ?? 0);
  const distanceKm =
    pickupCoords && dropCoords
      ? calculateDistanceKm(pickupCoords.lat, pickupCoords.lng, dropCoords.lat, dropCoords.lng)
      : null;

  if (settings.pricing_mode === 'tbd_by_client') {
    return {
      deliveryFare: null,
      distanceKm,
      label: 'To be confirmed directly (pending final fare rules)',
    };
  }

  if (settings.pricing_mode === 'fixed_zone') {
    const total = Number(settings.fixed_zone_fare) + sizeExtra;
    return {
      deliveryFare: Math.max(0, Math.round(total * 100) / 100),
      distanceKm,
      label: `Fixed local fare ₹${Math.max(0, total).toFixed(0)}`,
    };
  }

  // distance_based
  const base = Number(settings.base_delivery_fare) + sizeExtra;
  const distCharge = distanceKm !== null ? distanceKm * Number(settings.per_km_fare) : 0;
  const total = Math.round((base + distCharge) * 100) / 100;
  return {
    deliveryFare: Math.max(0, total),
    distanceKm,
    label:
      distanceKm !== null
        ? `Est. ₹${total.toFixed(0)} (${distanceKm} km)`
        : `Base ₹${base.toFixed(0)} + ₹${Number(settings.per_km_fare).toFixed(0)}/km`,
  };
}

export interface CustomerPassEligibility {
  canBook: boolean;
  reason: 'free_daily_booking' | 'active_pass' | 'pass_required';
  message: string;
}

export function evaluateCustomerPassEligibility(params: {
  bookingsToday: number;
  freeBookingsPerDay: number;
  hasActivePass: boolean;
  passPrice: number;
}): CustomerPassEligibility {
  if (params.bookingsToday < params.freeBookingsPerDay) {
    const remaining = params.freeBookingsPerDay - params.bookingsToday;
    return {
      canBook: true,
      reason: 'free_daily_booking',
      message: `${remaining} free booking${remaining > 1 ? 's' : ''} remaining today.`,
    };
  }
  if (params.hasActivePass) {
    return {
      canBook: true,
      reason: 'active_pass',
      message: 'Active daily pass covers additional bookings today.',
    };
  }
  return {
    canBook: false,
    reason: 'pass_required',
    message: `Free daily booking used. Activate your ₹${params.passPrice} daily pass to book again.`,
  };
}

/** Build a standard Indian UPI payment deep link for QR code generation. */
export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const qs = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim(),
    am: params.amount.toFixed(2),
    cu: 'INR',
    tn: params.note.trim().slice(0, 60),
  });
  return `upi://pay?${qs.toString()}`;
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return 'TBD';
  return `₹${Number(amount).toFixed(Number.isInteger(Number(amount)) ? 0 : 2)}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
