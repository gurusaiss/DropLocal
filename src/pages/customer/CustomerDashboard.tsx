import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  IndianRupee,
  Info,
  KeyRound,
  PackagePlus,
  Phone,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { MapPinPicker } from '@/components/MapPinPicker';
import { BookingStatusBadge } from '@/components/StatusBadge';
import { BookingStepper } from '@/components/BookingStepper';
import { EmptyState, ErrorState, LoadingState } from '@/components/LoadingState';
import { UpiPassCard } from '@/components/UpiPassCard';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { addDemoHistory, getDemoPassSummary, loadDemoStore, saveDemoStore } from '@/lib/demoData';
import {
  estimateDeliveryFare,
  evaluateCustomerPassEligibility,
  formatCurrency,
  formatDateTime,
} from '@/lib/pricing';
import {
  generateIdempotencyKey,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '@/lib/validation';
import type {
  Booking,
  BookingOtpView,
  ParcelSize,
  ParcelSizeCode,
  PassSummary,
} from '@/types/database';

const DRAFT_KEY = 'droplocal_customer_booking_draft_v1';

interface BookingDraft {
  pickupAreaId: string;
  pickupLandmark: string;
  pickupLat: number | null;
  pickupLng: number | null;
  dropAreaId: string;
  dropLandmark: string;
  dropLat: number | null;
  dropLng: number | null;
  senderName: string;
  senderPhone: string;
  receiverName: string;
  receiverPhone: string;
  parcelSize: ParcelSizeCode;
  parcelDescription: string;
  deliveryInstructions: string;
}

export const CustomerDashboard: React.FC = () => {
  const { user, profile, settings, serviceAreas, isDemoMode } = useAuth();
  const [activeTab, setActiveTab] = useState<'book' | 'bookings' | 'pass' | 'info'>('book');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [parcelSizes, setParcelSizes] = useState<ParcelSize[]>([]);
  const [passSummary, setPassSummary] = useState<PassSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [otpMap, setOtpMap] = useState<Record<string, BookingOtpView | null>>({});
  const [loadingOtpId, setLoadingOtpId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Booking form state (restored from localStorage for weak connectivity resilience)
  const [draft, setDraft] = useState<BookingDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) return JSON.parse(saved) as BookingDraft;
    } catch {
      // ignore
    }
    return {
      pickupAreaId: '',
      pickupLandmark: '',
      pickupLat: null,
      pickupLng: null,
      dropAreaId: '',
      dropLandmark: '',
      dropLat: null,
      dropLng: null,
      senderName: '',
      senderPhone: '',
      receiverName: '',
      receiverPhone: '',
      parcelSize: 'small',
      parcelDescription: '',
      deliveryInstructions: '',
    };
  });
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdBanner, setCreatedBanner] = useState<{
    code: string;
    otp?: string;
    isFree?: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore
    }
  }, [draft]);

  useEffect(() => {
    if (profile) {
      setDraft((prev) => ({
        ...prev,
        senderName: prev.senderName || profile.full_name,
        senderPhone: prev.senderPhone || profile.phone,
      }));
    }
  }, [profile]);

  const activeAreas = useMemo(
    () => serviceAreas.filter((a) => a.is_active),
    [serviceAreas],
  );

  const loadData = useCallback(async () => {
    if (!user) return;
    setError(null);
    if (isDemoMode) {
      const store = loadDemoStore();
      setBookings(store.bookings.filter((b) => b.customer_id === user.id));
      setParcelSizes(store.parcelSizes.filter((s) => s.is_enabled));
      setPassSummary(getDemoPassSummary(store, user.id, 'customer'));
      setLoading(false);
      return;
    }
    try {
      const [bookingsRes, sizesRes, passRes] = await Promise.all([
        supabase
          .from('bookings')
          .select(
            '*, pickup_area:service_areas!bookings_pickup_area_id_fkey(id,name), drop_area:service_areas!bookings_drop_area_id_fkey(id,name), rider:profiles!bookings_rider_id_fkey(full_name,phone)',
          )
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('parcel_sizes')
          .select('*')
          .eq('is_enabled', true)
          .order('sort_order', { ascending: true }),
        supabase.rpc('get_my_pass_summary', { p_pass_type: 'customer' }),
      ]);

      if (bookingsRes.error) throw bookingsRes.error;
      if (sizesRes.error) throw sizesRes.error;
      setBookings((bookingsRes.data as unknown as Booking[]) ?? []);
      setParcelSizes((sizesRes.data as ParcelSize[]) ?? []);
      if (passRes.data) setPassSummary(passRes.data as PassSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your bookings.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Realtime updates for customer's own bookings & pass approvals
  useEffect(() => {
    if (!user || isDemoMode) return;
    const channel = supabase
      .channel(`customer-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `customer_id=eq.${user.id}` },
        () => {
          void loadData();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'active_passes', filter: `user_id=eq.${user.id}` },
        () => {
          void loadData();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, loadData]);

  const eligibility = evaluateCustomerPassEligibility({
    bookingsToday: passSummary?.bookings_today ?? 0,
    freeBookingsPerDay:
      passSummary?.free_bookings_per_day ?? settings?.free_customer_bookings_per_day ?? 1,
    hasActivePass: passSummary?.has_active_pass ?? false,
    passPrice: passSummary?.pass_price ?? settings?.customer_daily_pass_price ?? 10,
  });

  const selectedSize = parcelSizes.find((s) => s.code === draft.parcelSize) ?? null;
  const fareEstimate = settings
    ? estimateDeliveryFare(
        settings,
        selectedSize,
        draft.pickupLat !== null && draft.pickupLng !== null
          ? { lat: draft.pickupLat, lng: draft.pickupLng }
          : null,
        draft.dropLat !== null && draft.dropLng !== null
          ? { lat: draft.dropLat, lng: draft.dropLng }
          : null,
      )
    : null;

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setCreatedBanner(null);

    if (!eligibility.canBook) {
      setActiveTab('pass');
      return;
    }

    if (draft.pickupLandmark.trim().length < 3 || draft.dropLandmark.trim().length < 3) {
      setFormError('Enter clear pickup and drop village/landmarks.');
      return;
    }
    if (!isValidIndianPhone(draft.senderPhone) || !isValidIndianPhone(draft.receiverPhone)) {
      setFormError('Enter valid 10-digit Indian mobile numbers for sender and receiver.');
      return;
    }
    if (draft.parcelDescription.trim().length < 2) {
      setFormError('Please describe the parcel (e.g., office keys, documents).');
      return;
    }

    setSubmitting(true);
    try {
      if (isDemoMode && user) {
        const store = loadDemoStore();
        const bkId = `bk-demo-${Date.now()}`;
        const code = `DL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        const otp = String(Math.floor(1000 + Math.random() * 9000));
        const pArea = store.serviceAreas.find((a) => a.id === draft.pickupAreaId) ?? null;
        const dArea = store.serviceAreas.find((a) => a.id === draft.dropAreaId) ?? null;
        const nowIso = new Date().toISOString();
        store.bookings.unshift({
          id: bkId,
          booking_code: code,
          customer_id: user.id,
          rider_id: null,
          status: 'REQUESTED',
          pickup_area_id: draft.pickupAreaId || null,
          pickup_landmark: draft.pickupLandmark.trim(),
          pickup_lat: draft.pickupLat,
          pickup_lng: draft.pickupLng,
          drop_area_id: draft.dropAreaId || null,
          drop_landmark: draft.dropLandmark.trim(),
          drop_lat: draft.dropLat,
          drop_lng: draft.dropLng,
          sender_name: draft.senderName.trim(),
          sender_phone: normalizeIndianPhone(draft.senderPhone),
          receiver_name: draft.receiverName.trim(),
          receiver_phone: normalizeIndianPhone(draft.receiverPhone),
          parcel_size: draft.parcelSize,
          parcel_description: draft.parcelDescription.trim(),
          delivery_instructions: draft.deliveryInstructions.trim() || null,
          is_free_daily_booking: eligibility.reason === 'free_daily_booking',
          platform_pass_fee: 0,
          estimated_delivery_fare: fareEstimate?.deliveryFare ?? null,
          pricing_mode_snapshot: store.settings.pricing_mode,
          dispatch_deadline_at: new Date(Date.now() + 10 * 60_000).toISOString(),
          accepted_at: null,
          picked_up_at: null,
          delivered_at: null,
          cancelled_at: null,
          cancellation_reason: null,
          created_at: nowIso,
          updated_at: nowIso,
          pickup_area: pArea ? { id: pArea.id, name: pArea.name } : null,
          drop_area: dArea ? { id: dArea.id, name: dArea.name } : null,
          customer: { full_name: profile?.full_name ?? 'Demo Customer', phone: profile?.phone ?? '9876543210' },
          rider: null,
        });
        store.otps[bkId] = { otp, expires_at: new Date(Date.now() + 3 * 3600_000).toISOString(), attempts: 0, max_attempts: 5, verified_at: null };
        addDemoHistory(store, bkId, null, 'REQUESTED', 'customer', 'Booking placed by customer (demo)');
        saveDemoStore(store);
        setCreatedBanner({ code, otp, isFree: eligibility.reason === 'free_daily_booking' });
        setDraft((p) => ({ ...p, dropLandmark: '', dropLat: null, dropLng: null, receiverName: '', receiverPhone: '', parcelDescription: '', deliveryInstructions: '' }));
        setIdempotencyKey(generateIdempotencyKey());
        await loadData();
        setActiveTab('bookings');
        return;
      }

      const { data, error: rpcErr } = await supabase.rpc('create_booking', {
        p_pickup_area_id: draft.pickupAreaId || null,
        p_pickup_landmark: draft.pickupLandmark.trim(),
        p_pickup_lat: draft.pickupLat,
        p_pickup_lng: draft.pickupLng,
        p_drop_area_id: draft.dropAreaId || null,
        p_drop_landmark: draft.dropLandmark.trim(),
        p_drop_lat: draft.dropLat,
        p_drop_lng: draft.dropLng,
        p_sender_name: draft.senderName.trim(),
        p_sender_phone: normalizeIndianPhone(draft.senderPhone),
        p_receiver_name: draft.receiverName.trim(),
        p_receiver_phone: normalizeIndianPhone(draft.receiverPhone),
        p_parcel_size: draft.parcelSize,
        p_parcel_description: draft.parcelDescription.trim(),
        p_delivery_instructions: draft.deliveryInstructions.trim() || null,
        p_idempotency_key: idempotencyKey,
      });

      if (rpcErr) throw rpcErr;
      const result = data as {
        booking_id: string;
        booking_code: string;
        delivery_otp?: string;
        is_free_daily_booking?: boolean;
      };

      setCreatedBanner({
        code: result.booking_code,
        otp: result.delivery_otp,
        isFree: result.is_free_daily_booking,
      });

      // Reset parcel fields & idempotency key for next booking
      setDraft((prev) => ({
        ...prev,
        dropLandmark: '',
        dropLat: null,
        dropLng: null,
        receiverName: '',
        receiverPhone: '',
        parcelDescription: '',
        deliveryInstructions: '',
      }));
      setIdempotencyKey(generateIdempotencyKey());
      await loadData();
      setActiveTab('bookings');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to place booking.';
      if (msg.includes('CUSTOMER_PASS_REQUIRED')) {
        setActiveTab('pass');
      }
      setFormError(msg.replace('CUSTOMER_PASS_REQUIRED: ', ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevealOtp = async (bookingId: string) => {
    setLoadingOtpId(bookingId);
    if (isDemoMode) {
      const store = loadDemoStore();
      setOtpMap((prev) => ({ ...prev, [bookingId]: store.otps[bookingId] ?? null }));
      setLoadingOtpId(null);
      return;
    }
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_my_booking_otp', {
        p_booking_id: bookingId,
      });
      if (rpcErr) throw rpcErr;
      setOtpMap((prev) => ({ ...prev, [bookingId]: (data as BookingOtpView) ?? null }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch OTP.');
    } finally {
      setLoadingOtpId(null);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!window.confirm('Cancel this parcel booking?')) return;
    setCancellingId(bookingId);
    if (isDemoMode) {
      const store = loadDemoStore();
      const target = store.bookings.find((b) => b.id === bookingId);
      if (target) {
        addDemoHistory(store, bookingId, target.status, 'CANCELLED', 'customer', 'Cancelled by customer (demo)');
        target.status = 'CANCELLED';
        target.cancelled_at = new Date().toISOString();
        target.cancellation_reason = 'Cancelled by customer';
        saveDemoStore(store);
      }
      await loadData();
      setCancellingId(null);
      return;
    }
    try {
      const { error: rpcErr } = await supabase.rpc('cancel_booking', {
        p_booking_id: bookingId,
        p_reason: 'Cancelled by customer',
      });
      if (rpcErr) throw rpcErr;
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setCancellingId(null);
    }
  };

  const pickupAreaObj = activeAreas.find((a) => a.id === draft.pickupAreaId);
  const dropAreaObj = activeAreas.find((a) => a.id === draft.dropAreaId);

  return (
    <MobileShell
      title={settings?.app_name ?? 'DropLocal'}
      subtitle={`Customer · ${profile?.full_name ?? ''}`}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as typeof activeTab)}
      tabs={[
        { id: 'book', label: 'Send Parcel', icon: <PackagePlus className="h-5 w-5" /> },
        { id: 'bookings', label: 'Bookings', icon: <ClipboardList className="h-5 w-5" /> },
        { id: 'pass', label: 'Daily Pass', icon: <IndianRupee className="h-5 w-5" /> },
        { id: 'info', label: 'Service Info', icon: <Info className="h-5 w-5" /> },
      ]}
    >
      {error && (
        <div className="mb-3">
          <ErrorState message={error} onRetry={() => void loadData()} />
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading your parcel service..." />
      ) : activeTab === 'book' ? (
        <div className="space-y-4">
          {/* Pass Eligibility Banner */}
          <div
            className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
              eligibility.canBook
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="text-xs">
              <p className="font-semibold">
                {eligibility.reason === 'free_daily_booking'
                  ? 'Free Booking Available'
                  : eligibility.reason === 'active_pass'
                    ? 'Daily Pass Active'
                    : 'Daily Pass Required'}
              </p>
              <p className="mt-0.5">{eligibility.message}</p>
            </div>
            {!eligibility.canBook && (
              <button
                type="button"
                onClick={() => setActiveTab('pass')}
                className="shrink-0 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Activate Pass
              </button>
            )}
          </div>

          <form onSubmit={handleCreateBooking} className="space-y-4">
            {/* Pickup Card */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <h2 className="text-sm font-bold text-stone-900">1. Pickup Location</h2>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Village / Service Area
                </label>
                <select
                  value={draft.pickupAreaId}
                  onChange={(e) => setDraft((p) => ({ ...p, pickupAreaId: e.target.value }))}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select village (optional if landmark is clear)</option>
                  {activeAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.mandal})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Landmark / Door No. / Street *
                </label>
                <input
                  type="text"
                  value={draft.pickupLandmark}
                  onChange={(e) => setDraft((p) => ({ ...p, pickupLandmark: e.target.value }))}
                  placeholder="e.g., Near RTC Complex, Main Road"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <MapPinPicker
                label="Pickup"
                lat={draft.pickupLat}
                lng={draft.pickupLng}
                fallbackCenter={
                  pickupAreaObj?.center_lat && pickupAreaObj?.center_lng
                    ? { lat: pickupAreaObj.center_lat, lng: pickupAreaObj.center_lng }
                    : null
                }
                onChange={({ lat, lng }) => setDraft((p) => ({ ...p, pickupLat: lat, pickupLng: lng }))}
              />
            </div>

            {/* Drop Card */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <h2 className="text-sm font-bold text-stone-900">2. Drop Location</h2>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Village / Service Area
                </label>
                <select
                  value={draft.dropAreaId}
                  onChange={(e) => setDraft((p) => ({ ...p, dropAreaId: e.target.value }))}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select village (optional if landmark is clear)</option>
                  {activeAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.mandal})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Landmark / Door No. / Street *
                </label>
                <input
                  type="text"
                  value={draft.dropLandmark}
                  onChange={(e) => setDraft((p) => ({ ...p, dropLandmark: e.target.value }))}
                  placeholder="e.g., Opposite Panchayat Office, Dimili"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <MapPinPicker
                label="Drop"
                lat={draft.dropLat}
                lng={draft.dropLng}
                fallbackCenter={
                  dropAreaObj?.center_lat && dropAreaObj?.center_lng
                    ? { lat: dropAreaObj.center_lat, lng: dropAreaObj.center_lng }
                    : null
                }
                onChange={({ lat, lng }) => setDraft((p) => ({ ...p, dropLat: lat, lng: lng }))}
              />
            </div>

            {/* Contacts */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <h2 className="text-sm font-bold text-stone-900">3. Sender &amp; Receiver</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Sender Name *</label>
                  <input
                    type="text"
                    value={draft.senderName}
                    onChange={(e) => setDraft((p) => ({ ...p, senderName: e.target.value }))}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Sender Mobile *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={draft.senderPhone}
                    onChange={(e) => setDraft((p) => ({ ...p, senderPhone: e.target.value }))}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Receiver Name *</label>
                  <input
                    type="text"
                    value={draft.receiverName}
                    onChange={(e) => setDraft((p) => ({ ...p, receiverName: e.target.value }))}
                    placeholder="Who will receive the parcel?"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Receiver Mobile *</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={draft.receiverPhone}
                    onChange={(e) => setDraft((p) => ({ ...p, receiverPhone: e.target.value }))}
                    placeholder="10-digit number"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Parcel Details */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900">4. Parcel Details</h2>
                <Link to="/restrictions" className="text-[11px] font-semibold text-teal-800 underline">
                  Prohibited items
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(parcelSizes.length > 0
                  ? parcelSizes
                  : ([
                      { code: 'small', label: 'Small', max_weight_note: 'Up to 2 kg' },
                      { code: 'medium', label: 'Medium', max_weight_note: 'Up to 7 kg' },
                      { code: 'large', label: 'Large', max_weight_note: 'Up to 15 kg' },
                    ] as ParcelSize[])
                ).map((size) => {
                  const selected = draft.parcelSize === size.code;
                  return (
                    <button
                      key={size.code}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, parcelSize: size.code }))}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-teal-700 bg-teal-50 text-teal-950'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      <p className="text-xs font-bold">{size.label}</p>
                      <p className="text-[10px] text-stone-500 mt-0.5 leading-tight">
                        {size.max_weight_note}
                      </p>
                    </button>
                  );
                })}
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">
                  What are you sending? *
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    { label: 'Office Keys', size: 'small' as ParcelSizeCode },
                    { label: 'Documents / Envelope', size: 'small' as ParcelSizeCode },
                    { label: 'Phone Charger', size: 'small' as ParcelSizeCode },
                    { label: 'Medicine Slip', size: 'small' as ParcelSizeCode },
                    { label: 'Parcel Box', size: 'medium' as ParcelSizeCode },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          parcelDescription: preset.label,
                          parcelSize: preset.size,
                        }))
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        draft.parcelDescription === preset.label
                          ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                          : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-teal-300 hover:bg-teal-50/40'
                      }`}
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={draft.parcelDescription}
                  onChange={(e) => setDraft((p) => ({ ...p, parcelDescription: e.target.value }))}
                  placeholder="e.g., Forgotten office keys, sealed envelope"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Delivery Instructions (optional)
                </label>
                <textarea
                  value={draft.deliveryInstructions}
                  onChange={(e) => setDraft((p) => ({ ...p, deliveryInstructions: e.target.value }))}
                  rows={2}
                  placeholder="e.g., Call receiver before arriving"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Pricing Transparency */}
            <div className="rounded-xl border border-stone-200 bg-stone-100 p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-stone-600">Platform fee today:</span>
                <span className="font-semibold text-stone-900">
                  {eligibility.reason === 'free_daily_booking'
                    ? '₹0 (First booking free)'
                    : eligibility.reason === 'active_pass'
                      ? 'Covered by active daily pass'
                      : `₹${settings?.customer_daily_pass_price ?? 10} pass needed`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-600">Parcel delivery charge:</span>
                <span className="font-semibold text-stone-900 text-right">
                  {fareEstimate?.label ?? 'Pending client confirmation'}
                </span>
              </div>
              <p className="text-[10px] text-stone-500 pt-1">
                Pass fees are platform fees separate from rider delivery transportation charges.
              </p>
            </div>

            {formError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs text-rose-800">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60 shadow-xs"
            >
              {submitting
                ? 'Placing Booking...'
                : eligibility.canBook
                  ? 'Place Parcel Booking'
                  : 'Activate Daily Pass to Continue'}
            </button>
          </form>
        </div>
      ) : activeTab === 'bookings' ? (
        <div className="space-y-3">
          {createdBanner && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-950 space-y-1">
              <p className="text-sm font-bold">Booking Placed: {createdBanner.code}</p>
              {createdBanner.otp && (
                <p className="text-xs">
                  Share this <strong>4-digit Delivery OTP</strong> with the receiver:{' '}
                  <span className="font-mono text-base font-extrabold tracking-widest bg-white border border-emerald-300 px-2 py-0.5 rounded ml-1">
                    {createdBanner.otp}
                  </span>
                </p>
              )}
              <p className="text-[11px] text-emerald-800">
                Waiting for an approved online rider to accept your request.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-900">Your Bookings ({bookings.length})</h2>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {bookings.length === 0 ? (
            <EmptyState
              title="No parcel bookings yet"
              description="Place your first local parcel pickup & drop request."
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab('book')}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Send a Parcel
                </button>
              }
            />
          ) : (
            bookings.map((b) => {
              const otpInfo = otpMap[b.id];
              const canCancel = b.status === 'REQUESTED' || b.status === 'ACCEPTED';
              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3 card-interactive animate-fade-in"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono font-bold text-stone-900 tabular-nums">{b.booking_code}</p>
                      <p className="text-[11px] text-stone-500">{formatDateTime(b.created_at)}</p>
                    </div>
                    <BookingStatusBadge status={b.status} />
                  </div>

                  <BookingStepper status={b.status} />

                  <div className="text-xs space-y-1 bg-stone-50 rounded-xl p-2.5 border border-stone-100">
                    <p>
                      <span className="font-semibold text-stone-600">Pickup:</span>{' '}
                      {b.pickup_area?.name ? `${b.pickup_area.name} — ` : ''}
                      {b.pickup_landmark}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-600">Drop:</span>{' '}
                      {b.drop_area?.name ? `${b.drop_area.name} — ` : ''}
                      {b.drop_landmark}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-600">Parcel:</span>{' '}
                      <span className="capitalize">{b.parcel_size}</span> · {b.parcel_description}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-600">Delivery Fare:</span>{' '}
                      {formatCurrency(b.estimated_delivery_fare)}
                    </p>
                  </div>

                  {b.rider && (
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-sky-950">Rider: {b.rider.full_name}</p>
                        <p className="text-sky-800">{b.rider.phone}</p>
                      </div>
                      {b.rider.phone && (
                        <a
                          href={`tel:${b.rider.phone}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Call
                        </a>
                      )}
                    </div>
                  )}

                  {b.status !== 'DELIVERED' && b.status !== 'CANCELLED' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleRevealOtp(b.id)}
                        disabled={loadingOtpId === b.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {otpInfo?.otp ? `Delivery OTP: ${otpInfo.otp}` : 'Show Delivery OTP'}
                      </button>

                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => void handleCancelBooking(b.id)}
                          disabled={cancellingId === b.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {cancellingId === b.id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : activeTab === 'pass' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-stone-200 bg-white p-3.5 flex items-center justify-between text-xs">
            <span className="text-stone-600">Bookings placed today (IST):</span>
            <span className="font-bold text-stone-900">
              {passSummary?.bookings_today ?? 0} ({passSummary?.free_bookings_per_day ?? 1} free/day)
            </span>
          </div>
          <UpiPassCard
            passType="customer"
            summary={passSummary}
            settings={settings}
            onSubmitted={loadData}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 text-xs text-stone-700">
            <h2 className="text-sm font-bold text-stone-900">Service Availability</h2>
            <p>
              {settings?.service_hours_text ??
                'Fulfilment depends on approved online riders in your area. We do not guarantee 24/7 delivery.'}
            </p>
            <p className="pt-1">
              <strong>Support:</strong>{' '}
              <a
                href={`tel:${settings?.support_phone ?? ''}`}
                className="text-teal-800 font-semibold underline"
              >
                {settings?.support_phone ?? 'Pending client confirmation'}
              </a>
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2 text-xs">
            <h2 className="text-sm font-bold text-stone-900">Policies &amp; Compliance</h2>
            <div className="flex flex-col gap-2">
              <Link to="/privacy" className="text-teal-800 underline font-medium">
                Privacy Policy
              </Link>
              <Link to="/terms" className="text-teal-800 underline font-medium">
                Terms &amp; Conditions
              </Link>
              <Link to="/restrictions" className="text-teal-800 underline font-medium">
                Permitted &amp; Prohibited Parcels
              </Link>
              <Link to="/refund-policy" className="text-teal-800 underline font-medium">
                Cancellation &amp; Refund Policy
              </Link>
              <Link to="/delete-account" className="text-rose-700 underline font-medium">
                Request Account Deletion
              </Link>
            </div>
          </div>
        </div>
      )}
    </MobileShell>
  );
};
