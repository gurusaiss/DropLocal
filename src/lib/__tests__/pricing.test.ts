import { describe, expect, it } from 'vitest';
import {
  buildUpiUri,
  calculateDistanceKm,
  estimateDeliveryFare,
  evaluateCustomerPassEligibility,
} from '@/lib/pricing';
import type { PricingSettings } from '@/types/database';

const baseSettings: PricingSettings = {
  id: 1,
  app_name: 'DropLocal',
  customer_daily_pass_price: 10,
  rider_daily_pass_price: 19,
  free_customer_bookings_per_day: 1,
  pass_validity_mode: 'end_of_day_ist',
  pricing_mode: 'tbd_by_client',
  base_delivery_fare: 20,
  per_km_fare: 5,
  fixed_zone_fare: 40,
  dispatch_timeout_minutes: 10,
  cancellation_window_minutes: 10,
  otp_expiry_minutes: 180,
  otp_max_attempts: 5,
  upi_id: 'merchant@upi',
  upi_payee_name: 'DropLocal Test',
  upi_instructions: 'Pay and submit UTR',
  enable_live_payments: false,
  service_hours_text: 'Depends on online riders',
  support_phone: '+910000000000',
};

describe('evaluateCustomerPassEligibility', () => {
  it('allows first booking of the day for free without a pass', () => {
    const res = evaluateCustomerPassEligibility({
      bookingsToday: 0,
      freeBookingsPerDay: 1,
      hasActivePass: false,
      passPrice: 10,
    });
    expect(res.canBook).toBe(true);
    expect(res.reason).toBe('free_daily_booking');
  });

  it('requires ₹10 daily pass for subsequent bookings without an active pass', () => {
    const res = evaluateCustomerPassEligibility({
      bookingsToday: 1,
      freeBookingsPerDay: 1,
      hasActivePass: false,
      passPrice: 10,
    });
    expect(res.canBook).toBe(false);
    expect(res.reason).toBe('pass_required');
    expect(res.message).toContain('₹10');
  });

  it('allows additional bookings when customer has an active daily pass', () => {
    const res = evaluateCustomerPassEligibility({
      bookingsToday: 4,
      freeBookingsPerDay: 1,
      hasActivePass: true,
      passPrice: 10,
    });
    expect(res.canBook).toBe(true);
    expect(res.reason).toBe('active_pass');
  });
});

describe('estimateDeliveryFare', () => {
  it('never invents a delivery fare when pricing_mode is tbd_by_client', () => {
    const res = estimateDeliveryFare(baseSettings, { extra_charge: 10 });
    expect(res.deliveryFare).toBeNull();
    expect(res.label).toContain('pending');
  });

  it('calculates fixed_zone fare plus parcel size extra charge', () => {
    const res = estimateDeliveryFare(
      { ...baseSettings, pricing_mode: 'fixed_zone', fixed_zone_fare: 40 },
      { extra_charge: 15 },
    );
    expect(res.deliveryFare).toBe(55);
  });

  it('calculates distance_based fare using Haversine coordinates', () => {
    const km = calculateDistanceKm(17.5519, 82.8529, 17.53, 82.878);
    expect(km).toBeGreaterThan(2);
    expect(km).toBeLessThan(5);

    const res = estimateDeliveryFare(
      { ...baseSettings, pricing_mode: 'distance_based', base_delivery_fare: 20, per_km_fare: 5 },
      { extra_charge: 0 },
      { lat: 17.5519, lng: 82.8529 },
      { lat: 17.53, lng: 82.878 },
    );
    expect(res.deliveryFare).toBeCloseTo(20 + km * 5, 1);
  });
});

describe('buildUpiUri', () => {
  it('builds a valid upi://pay link with INR amount', () => {
    const uri = buildUpiUri({
      upiId: 'client@ybl',
      payeeName: 'DropLocal',
      amount: 19,
      note: 'Rider Daily Pass',
    });
    expect(uri.startsWith('upi://pay?')).toBe(true);
    expect(uri).toContain('pa=client%40ybl');
    expect(uri).toContain('am=19.00');
    expect(uri).toContain('cu=INR');
  });
});
