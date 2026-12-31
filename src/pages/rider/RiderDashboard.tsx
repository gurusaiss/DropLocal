import React, { useCallback, useEffect, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  Navigation,
  Phone,
  Power,
  RefreshCw,
  ShieldAlert,
  Upload,
  UserCheck,
} from 'lucide-react';
import { MobileShell } from '@/components/MobileShell';
import { ApprovalBadge, BookingStatusBadge } from '@/components/StatusBadge';
import { BookingStepper } from '@/components/BookingStepper';
import { EmptyState, ErrorState, LoadingState } from '@/components/LoadingState';
import { UpiPassCard } from '@/components/UpiPassCard';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { addDemoHistory, getDemoPassSummary, loadDemoStore, saveDemoStore } from '@/lib/demoData';
import { getGoogleMapsNavUrl } from '@/lib/maps';
import { formatCurrency, formatDateTime } from '@/lib/pricing';
import { isValidOtp } from '@/lib/validation';
import type { Booking, PassSummary } from '@/types/database';

export const RiderDashboard: React.FC = () => {
  const { user, profile, riderProfile, settings, serviceAreas, refreshProfile, isDemoMode } = useAuth();
  const [activeTab, setActiveTab] = useState<'requests' | 'active' | 'pass' | 'profile'>('requests');
  const [openRequests, setOpenRequests] = useState<Booking[]>([]);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [passSummary, setPassSummary] = useState<PassSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [pickingUpId, setPickingUpId] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [togglingOnline, setTogglingOnline] = useState(false);

  // Onboarding / ID upload fields
  const [vehicleNumber, setVehicleNumber] = useState(riderProfile?.vehicle_number ?? '');
  const [serviceAreaId, setServiceAreaId] = useState(riderProfile?.service_area_id ?? '');
  const [uploadingId, setUploadingId] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (riderProfile) {
      setVehicleNumber(riderProfile.vehicle_number || '');
      setServiceAreaId(riderProfile.service_area_id || '');
    }
  }, [riderProfile]);

  const isApproved = riderProfile?.approval_status === 'approved';
  const hasActivePass = Boolean(passSummary?.has_active_pass);
  const canGoOnline = isApproved && hasActivePass;

  const loadData = useCallback(async () => {
    if (!user) return;
    setError(null);
    if (isDemoMode) {
      const store = loadDemoStore();
      setPassSummary(getDemoPassSummary(store, user.id, 'rider'));
      setMyBookings(store.bookings.filter((b) => b.rider_id === user.id));
      setOpenRequests(store.bookings.filter((b) => b.status === 'REQUESTED' && !b.rider_id));
      setLoading(false);
      return;
    }
    try {
      const [passRes, myRes, openRes] = await Promise.all([
        supabase.rpc('get_my_pass_summary', { p_pass_type: 'rider' }),
        supabase
          .from('bookings')
          .select(
            '*, pickup_area:service_areas!bookings_pickup_area_id_fkey(id,name), drop_area:service_areas!bookings_drop_area_id_fkey(id,name)',
          )
          .eq('rider_id', user.id)
          .order('created_at', { ascending: false })
          .limit(40),
        supabase
          .from('bookings')
          .select(
            '*, pickup_area:service_areas!bookings_pickup_area_id_fkey(id,name), drop_area:service_areas!bookings_drop_area_id_fkey(id,name)',
          )
          .eq('status', 'REQUESTED')
          .is('rider_id', null)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);

      if (passRes.data) setPassSummary(passRes.data as PassSummary);
      if (myRes.error) throw myRes.error;
      setMyBookings((myRes.data as unknown as Booking[]) ?? []);
      setOpenRequests((openRes.data as unknown as Booking[]) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rider workspace.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Realtime updates for bookings, rider approval status, and rider pass activation
  useEffect(() => {
    if (!user || isDemoMode) return;
    const channel = supabase
      .channel(`rider-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        void loadData();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'active_passes', filter: `user_id=eq.${user.id}` },
        () => {
          void loadData();
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rider_profiles', filter: `user_id=eq.${user.id}` },
        () => {
          void refreshProfile();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, loadData, refreshProfile]);

  const handleToggleOnline = async () => {
    if (!user || !riderProfile) return;
    setError(null);
    if (!riderProfile.is_online && !canGoOnline) {
      setError(
        !isApproved
          ? 'Only admin-approved riders can go online.'
          : 'Please activate your daily rider pass before going online.',
      );
      return;
    }

    setTogglingOnline(true);
    try {
      if (isDemoMode) {
        const store = loadDemoStore();
        const r = store.riders.find((item) => item.user_id === user.id);
        if (r) r.is_online = !riderProfile.is_online;
        saveDemoStore(store);
        await refreshProfile();
        await loadData();
        return;
      }
      const { error: updErr } = await supabase
        .from('rider_profiles')
        .update({ is_online: !riderProfile.is_online })
        .eq('user_id', user.id);
      if (updErr) throw updErr;
      await refreshProfile();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update availability.');
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleAcceptBooking = async (bookingId: string) => {
    setError(null);
    setNotice(null);
    setAcceptingId(bookingId);
    try {
      if (isDemoMode && user) {
        const store = loadDemoStore();
        const b = store.bookings.find((item) => item.id === bookingId);
        if (b && b.status === 'REQUESTED') {
          b.status = 'ACCEPTED';
          b.rider_id = user.id;
          b.rider = { full_name: profile?.full_name ?? 'Srinivas Rao', phone: profile?.phone ?? '9848011223' };
          b.accepted_at = new Date().toISOString();
          addDemoHistory(store, bookingId, 'REQUESTED', 'ACCEPTED', 'rider', 'Accepted by rider (demo)');
          saveDemoStore(store);
        }
        setNotice('Booking accepted! Head to pickup location.');
        await loadData();
        setActiveTab('active');
        return;
      }
      const { error: rpcErr } = await supabase.rpc('accept_booking', { p_booking_id: bookingId });
      if (rpcErr) throw rpcErr;
      setNotice('Booking accepted! Head to pickup location.');
      await loadData();
      setActiveTab('active');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to accept booking.';
      setError(msg.replace('ALREADY_TAKEN: ', '').replace('RIDER_PASS_REQUIRED: ', ''));
      await loadData();
    } finally {
      setAcceptingId(null);
    }
  };

  const handlePickUp = async (bookingId: string) => {
    setError(null);
    setPickingUpId(bookingId);
    try {
      if (isDemoMode) {
        const store = loadDemoStore();
        const b = store.bookings.find((item) => item.id === bookingId);
        if (b && b.status === 'ACCEPTED') {
          b.status = 'PICKED_UP';
          b.picked_up_at = new Date().toISOString();
          addDemoHistory(store, bookingId, 'ACCEPTED', 'PICKED_UP', 'rider', 'Parcel picked up (demo)');
          saveDemoStore(store);
        }
        setNotice('Parcel marked as Picked Up.');
        await loadData();
        return;
      }
      const { error: rpcErr } = await supabase.rpc('mark_booking_picked_up', {
        p_booking_id: bookingId,
      });
      if (rpcErr) throw rpcErr;
      setNotice('Parcel marked as Picked Up.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setPickingUpId(null);
    }
  };

  const handleVerifyOtp = async (bookingId: string) => {
    setError(null);
    const otp = (otpInputs[bookingId] ?? '').trim();
    if (!isValidOtp(otp)) {
      setError('Enter the exact 4-digit OTP provided by the receiver.');
      return;
    }

    setVerifyingId(bookingId);
    try {
      if (isDemoMode) {
        const store = loadDemoStore();
        const b = store.bookings.find((item) => item.id === bookingId);
        const otpRec = store.otps[bookingId];
        if (!otpRec || otpRec.otp !== otp) {
          throw new Error(`Invalid demo OTP. Hint: try ${otpRec?.otp ?? '7390'}`);
        }
        if (b) {
          b.status = 'DELIVERED';
          b.delivered_at = new Date().toISOString();
          otpRec.verified_at = b.delivered_at;
          addDemoHistory(store, bookingId, 'PICKED_UP', 'DELIVERED', 'rider', 'Delivered via OTP (demo)');
          saveDemoStore(store);
        }
        setOtpInputs((prev) => ({ ...prev, [bookingId]: '' }));
        setNotice('Delivery verified and completed!');
        await loadData();
        return;
      }
      const { error: rpcErr } = await supabase.rpc('verify_delivery_otp', {
        p_booking_id: bookingId,
        p_otp: otp,
      });
      if (rpcErr) throw rpcErr;
      setOtpInputs((prev) => ({ ...prev, [bookingId]: '' }));
      setNotice('Delivery verified and completed!');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleUploadId = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.size > 3 * 1024 * 1024) {
      setError('Image must be smaller than 3 MB.');
      return;
    }
    setError(null);
    setUploadingId(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${user.id}/id-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('rider-documents')
        .upload(path, file, { upsert: true });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase
        .from('rider_profiles')
        .update({ id_document_path: path })
        .eq('user_id', user.id);
      if (dbErr) throw dbErr;

      setNotice('ID/profile image uploaded for admin review.');
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploadingId(false);
    }
  };

  const handleSaveRiderDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSavingProfile(true);
    try {
      const { error: dbErr } = await supabase
        .from('rider_profiles')
        .update({
          vehicle_number: vehicleNumber.trim().toUpperCase(),
          service_area_id: serviceAreaId || null,
        })
        .eq('user_id', user.id);
      if (dbErr) throw dbErr;
      setNotice('Rider details saved.');
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const activeDeliveries = myBookings.filter(
    (b) => b.status === 'ACCEPTED' || b.status === 'PICKED_UP',
  );
  const pastDeliveries = myBookings.filter(
    (b) => b.status === 'DELIVERED' || b.status === 'CANCELLED',
  );
  const visibleRequests = openRequests.filter((b) => !skippedIds.includes(b.id));

  return (
    <MobileShell
      title={settings?.app_name ?? 'DropLocal'}
      subtitle={`Rider · ${profile?.full_name ?? ''}`}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as typeof activeTab)}
      tabs={[
        { id: 'requests', label: 'Requests', icon: <Bike className="h-5 w-5" /> },
        { id: 'active', label: `Active (${activeDeliveries.length})`, icon: <ClipboardList className="h-5 w-5" /> },
        { id: 'pass', label: 'Daily Pass', icon: <IndianRupee className="h-5 w-5" /> },
        { id: 'profile', label: 'KYC / Profile', icon: <UserCheck className="h-5 w-5" /> },
      ]}
    >
      {/* Approval & Online Toggle Strip */}
      <div className="mb-4 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                riderProfile?.is_online ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-stone-300'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-bold text-stone-800">
              {riderProfile?.is_online ? 'Available for Requests' : 'Currently Offline'}
            </span>
            <ApprovalBadge status={riderProfile?.approval_status ?? 'pending'} />
          </div>
          <p className="text-[11px] text-stone-500 mt-1 pl-4.5">
            Daily Pass: <strong className={hasActivePass ? 'text-emerald-700' : 'text-amber-700'}>{hasActivePass ? 'Active' : 'Inactive'}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleToggleOnline()}
          disabled={togglingOnline || (!riderProfile?.is_online && !canGoOnline)}
          className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
            riderProfile?.is_online
              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
              : 'bg-stone-200 text-stone-800 hover:bg-stone-300'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {riderProfile?.is_online ? 'Online' : 'Offline'}
        </button>
      </div>

      {!isApproved && (
        <div className="mb-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <div>
            <p className="font-semibold">
              {riderProfile?.approval_status === 'rejected'
                ? 'Registration Rejected'
                : riderProfile?.approval_status === 'blocked'
                  ? 'Account Blocked'
                  : 'Waiting for Admin Approval'}
            </p>
            <p className="mt-0.5">
              {riderProfile?.rejection_reason ??
                'Upload your ID/profile image in KYC / Profile so Admin can verify your account.'}
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="mb-3">
          <ErrorState message={error} onRetry={() => void loadData()} />
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading rider feed..." />
      ) : activeTab === 'requests' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-900">Nearby Requests ({visibleRequests.length})</h2>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {!isApproved || !hasActivePass ? (
            <EmptyState
              title={!isApproved ? 'Admin approval required' : 'Rider daily pass required'}
              description={
                !isApproved
                  ? 'Complete your KYC/Profile upload and wait for approval to view requests.'
                  : 'Activate your daily pass in the Daily Pass tab to accept eligible bookings.'
              }
              action={
                <button
                  type="button"
                  onClick={() => setActiveTab(!isApproved ? 'profile' : 'pass')}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {!isApproved ? 'Go to KYC / Profile' : 'Activate Daily Pass'}
                </button>
              }
            />
          ) : visibleRequests.length === 0 ? (
            <EmptyState
              title="No open parcel requests right now"
              description="Keep yourself Online. New bookings will appear here automatically."
            />
          ) : (
            visibleRequests.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2.5 card-interactive animate-fade-in"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-stone-900">{b.booking_code}</span>
                  <span className="rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-900">
                    {b.parcel_size}
                  </span>
                </div>
                <div className="text-xs space-y-1 text-stone-700">
                  <p>
                    <strong>Pickup:</strong> {b.pickup_area?.name ? `${b.pickup_area.name} — ` : ''}
                    {b.pickup_landmark}
                  </p>
                  <p>
                    <strong>Drop:</strong> {b.drop_area?.name ? `${b.drop_area.name} — ` : ''}
                    {b.drop_landmark}
                  </p>
                  <p>
                    <strong>Parcel:</strong> {b.parcel_description}
                  </p>
                  <p>
                    <strong>Est. Delivery Fare:</strong> {formatCurrency(b.estimated_delivery_fare)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSkippedIds((prev) => [...prev, b.id])}
                    className="rounded-xl border border-stone-300 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAcceptBooking(b.id)}
                    disabled={acceptingId === b.id || !riderProfile?.is_online}
                    className="flex-1 rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {acceptingId === b.id
                      ? 'Accepting...'
                      : !riderProfile?.is_online
                        ? 'Go Online to Accept'
                        : 'Accept Booking'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'active' ? (
        <div className="space-y-4">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-stone-900">
              Active Deliveries ({activeDeliveries.length})
            </h2>
            {activeDeliveries.length === 0 ? (
              <EmptyState title="No active deliveries" description="Accepted bookings will appear here." />
            ) : (
              activeDeliveries.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3 card-interactive animate-fade-in"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold tabular-nums">{b.booking_code}</span>
                    <BookingStatusBadge status={b.status} />
                  </div>
                  <BookingStepper status={b.status} />

                  {/* Pickup Section */}
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs space-y-2">
                    <div>
                      <p className="font-bold text-stone-900">Pickup: {b.sender_name}</p>
                      <p className="text-stone-600">
                        {b.pickup_area?.name ? `${b.pickup_area.name} — ` : ''}
                        {b.pickup_landmark}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={`tel:${b.sender_phone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Call Sender
                      </a>
                      <a
                        href={getGoogleMapsNavUrl({
                          lat: b.pickup_lat,
                          lng: b.pickup_lng,
                          landmark: b.pickup_landmark,
                        })}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        Maps
                      </a>
                    </div>
                  </div>

                  {/* Drop Section */}
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs space-y-2">
                    <div>
                      <p className="font-bold text-stone-900">Drop: {b.receiver_name}</p>
                      <p className="text-stone-600">
                        {b.drop_area?.name ? `${b.drop_area.name} — ` : ''}
                        {b.drop_landmark}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={`tel:${b.receiver_phone}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Call Receiver
                      </a>
                      <a
                        href={getGoogleMapsNavUrl({
                          lat: b.drop_lat,
                          lng: b.drop_lng,
                          landmark: b.drop_landmark,
                        })}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        Maps
                      </a>
                    </div>
                  </div>

                  <p className="text-xs text-stone-700">
                    <strong>Parcel ({b.parcel_size}):</strong> {b.parcel_description}
                    {b.delivery_instructions ? ` · Note: ${b.delivery_instructions}` : ''}
                  </p>

                  {b.status === 'ACCEPTED' && (
                    <button
                      type="button"
                      onClick={() => void handlePickUp(b.id)}
                      disabled={pickingUpId === b.id}
                      className="w-full rounded-xl bg-indigo-700 py-2.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-60"
                    >
                      {pickingUpId === b.id ? 'Updating...' : 'Mark Parcel as Picked Up'}
                    </button>
                  )}

                  {b.status === 'PICKED_UP' && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2">
                      <label className="block text-xs font-bold text-emerald-950">
                        Enter 4-digit Receiver OTP to Complete Delivery
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={otpInputs[b.id] ?? ''}
                          onChange={(e) =>
                            setOtpInputs((prev) => ({
                              ...prev,
                              [b.id]: e.target.value.replace(/\D/g, ''),
                            }))
                          }
                          placeholder="0000"
                          className="w-28 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-center font-mono text-base font-bold tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() => void handleVerifyOtp(b.id)}
                          disabled={verifyingId === b.id}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {verifyingId === b.id ? 'Verifying...' : 'Verify & Deliver'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              History ({pastDeliveries.length})
            </h3>
            {pastDeliveries.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-mono font-bold text-stone-900">{b.booking_code}</p>
                  <p className="text-[11px] text-stone-500">
                    {b.drop_landmark} · {formatDateTime(b.delivered_at ?? b.created_at)}
                  </p>
                </div>
                <BookingStatusBadge status={b.status} />
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'pass' ? (
        <UpiPassCard
          passType="rider"
          summary={passSummary}
          settings={settings}
          onSubmitted={loadData}
        />
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleSaveRiderDetails} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
            <h2 className="text-sm font-bold text-stone-900">Vehicle &amp; Service Area</h2>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Vehicle Registration Number
              </label>
              <input
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono uppercase"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Primary Village / Zone
              </label>
              <select
                value={serviceAreaId}
                onChange={(e) => setServiceAreaId(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select primary area</option>
                {serviceAreas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full rounded-xl bg-teal-700 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Details'}
            </button>
          </form>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
            <h2 className="text-sm font-bold text-stone-900">ID / Profile Image Verification</h2>
            <p className="text-xs text-stone-600">
              Upload a clear profile photo or basic driving license/ID image for admin verification.
              Stored privately. <strong>Do not upload Aadhaar unless specifically required later.</strong>
            </p>
            {riderProfile?.id_document_path && (
              <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Document uploaded ({riderProfile.id_document_path.split('/').pop()}).
              </p>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-100">
              <Upload className="h-4 w-4" />
              {uploadingId ? 'Uploading...' : 'Choose Image (JPG/PNG/WebP, max 3MB)'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleUploadId(e)}
                className="hidden"
                disabled={uploadingId}
              />
            </label>
          </div>
        </div>
      )}
    </MobileShell>
  );
};
