import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bike,
  Check,
  ClipboardList,
  Download,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { OfflineBanner } from '@/components/OfflineBanner';
import { ApprovalBadge, BookingStatusBadge } from '@/components/StatusBadge';
import { ErrorState, LoadingState } from '@/components/LoadingState';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { addDemoHistory, demoReviewRider, loadDemoStore, resetDemoStore, saveDemoStore } from '@/lib/demoData';
import { buildCsv, downloadCsvFile } from '@/lib/export';
import { getGoogleMapsNavUrl } from '@/lib/maps';
import { formatCurrency, formatDateTime } from '@/lib/pricing';
import type {
  AdminAuditLog,
  Booking,
  BookingStatusHistoryItem,
  ParcelSize,
  PassTransaction,
  PricingMode,
  PricingSettings,
  RiderWithProfile,
  ServiceArea,
} from '@/types/database';

type AdminTab = 'overview' | 'riders' | 'bookings' | 'payments' | 'settings' | 'audit';

export const AdminDashboard: React.FC = () => {
  const { user, profile, isAdmin, isDemoMode, demoLogin, loading: authLoading, settings, refreshSettings, signOut } =
    useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [customerCount, setCustomerCount] = useState(0);
  const [riders, setRiders] = useState<RiderWithProfile[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [transactions, setTransactions] = useState<PassTransaction[]>([]);
  const [areas, setAreas] = useState<ServiceArea[]>([]);
  const [sizes, setSizes] = useState<ParcelSize[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [deletionRequests, setDeletionRequests] = useState<
    { id: string; email: string; phone: string | null; reason: string | null; status: string; created_at: string }[]
  >([]);
  const [signedDocUrl, setSignedDocUrl] = useState<{ riderId: string; url: string } | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [bookingHistory, setBookingHistory] = useState<BookingStatusHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Settings form state
  const [formSettings, setFormSettings] = useState<PricingSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // New village form
  const [newVillageName, setNewVillageName] = useState('');
  const [newVillageCode, setNewVillageCode] = useState('');
  const [newVillageMandal, setNewVillageMandal] = useState('Elamanchili');

  // Admin login state when signed out
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  useEffect(() => {
    if (settings) setFormSettings(settings);
  }, [settings]);

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setError(null);
    if (isDemoMode) {
      const store = loadDemoStore();
      setCustomerCount(12);
      setRiders([...store.riders]);
      setBookings([...store.bookings]);
      setTransactions([...store.transactions]);
      setAreas([...store.serviceAreas]);
      setSizes([...store.parcelSizes]);
      setAuditLogs([...store.auditLogs]);
      setDeletionRequests([...store.deletionRequests]);
      setFormSettings({ ...store.settings });
      setLoading(false);
      return;
    }
    try {
      const [custRes, riderRes, bookRes, txRes, areaRes, sizeRes, auditRes, delRes] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'customer'),
        supabase
          .from('rider_profiles')
          .select('*, profiles(id,full_name,phone,email), service_areas(id,name)')
          .order('created_at', { ascending: false }),
        supabase
          .from('bookings')
          .select(
            '*, pickup_area:service_areas!bookings_pickup_area_id_fkey(id,name), drop_area:service_areas!bookings_drop_area_id_fkey(id,name), customer:profiles!bookings_customer_id_fkey(full_name,phone), rider:profiles!bookings_rider_id_fkey(full_name,phone)',
          )
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('pass_transactions')
          .select('*, profiles(full_name,phone,email)')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase.from('service_areas').select('*').order('sort_order', { ascending: true }),
        supabase.from('parcel_sizes').select('*').order('sort_order', { ascending: true }),
        supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.from('account_deletion_requests').select('*').order('created_at', { ascending: false }).limit(50),
      ]);

      setCustomerCount(custRes.count ?? 0);
      setRiders((riderRes.data as unknown as RiderWithProfile[]) ?? []);
      setBookings((bookRes.data as unknown as Booking[]) ?? []);
      setTransactions((txRes.data as unknown as PassTransaction[]) ?? []);
      setAreas((areaRes.data as ServiceArea[]) ?? []);
      setSizes((sizeRes.data as ParcelSize[]) ?? []);
      setAuditLogs((auditRes.data as AdminAuditLog[]) ?? []);
      setDeletionRequests(
        (delRes.data as { id: string; email: string; phone: string | null; reason: string | null; status: string; created_at: string }[]) ?? [],
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authLoading) void loadAll();
  }, [authLoading, loadAll]);

  useEffect(() => {
    if (!isAdmin || isDemoMode) return;
    const ch = supabase
      .channel('admin-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => void loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pass_transactions' }, () => void loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_profiles' }, () => void loadAll())
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [isAdmin, loadAll]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr(null);
    if (isDemoMode) {
      demoLogin('admin', loginEmail || undefined);
      return;
    }
    setLoginBusy(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim().toLowerCase(),
        password: loginPassword,
      });
      if (err) throw err;
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleReviewRider = async (
    riderId: string,
    status: 'approved' | 'rejected' | 'blocked',
  ) => {
    const reason =
      status === 'rejected' || status === 'blocked'
        ? window.prompt(`Reason for ${status}:`) ?? undefined
        : undefined;
    if (isDemoMode) {
      const store = loadDemoStore();
      demoReviewRider(store, riderId, status, reason);
      setNotice(`Rider updated to ${status} (demo).`);
      await loadAll();
      return;
    }
    try {
      const { error: rpcErr } = await supabase.rpc('admin_review_rider', {
        p_rider_id: riderId,
        p_status: status,
        p_reason: reason ?? null,
      });
      if (rpcErr) throw rpcErr;
      setNotice(`Rider updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update rider.');
    }
  };

  const handleViewRiderDoc = async (riderId: string, path: string | null) => {
    if (!path) return;
    const { data, error: err } = await supabase.storage
      .from('rider-documents')
      .createSignedUrl(path, 300);
    if (err || !data?.signedUrl) {
      setError('Could not generate signed URL for document.');
      return;
    }
    setSignedDocUrl({ riderId, url: data.signedUrl });
  };

  const handleAssignRider = async (bookingId: string, riderId: string) => {
    if (!riderId) return;
    if (isDemoMode) {
      const store = loadDemoStore();
      const b = store.bookings.find((item) => item.id === bookingId);
      const r = store.riders.find((item) => item.user_id === riderId);
      if (b && r) {
        addDemoHistory(store, bookingId, b.status, 'ACCEPTED', 'admin', `Manually assigned to ${r.profiles?.full_name ?? riderId} (demo)`);
        b.rider_id = riderId;
        b.rider = { full_name: r.profiles?.full_name ?? 'Rider', phone: r.profiles?.phone ?? '' };
        b.status = 'ACCEPTED';
        b.accepted_at = new Date().toISOString();
        saveDemoStore(store);
      }
      setNotice('Rider manually assigned (demo).');
      await loadAll();
      return;
    }
    try {
      const { error: rpcErr } = await supabase.rpc('admin_assign_rider', {
        p_booking_id: bookingId,
        p_rider_id: riderId,
      });
      if (rpcErr) throw rpcErr;
      setNotice('Rider manually assigned.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual dispatch failed.');
    }
  };

  const handleVerifyTx = async (txId: string, approve: boolean) => {
    const reason = !approve ? window.prompt('Reason for rejecting payment:') ?? undefined : undefined;
    if (isDemoMode) {
      const store = loadDemoStore();
      const tx = store.transactions.find((t) => t.id === txId);
      if (tx) {
        tx.status = approve ? 'verified' : 'rejected';
        tx.verified_at = new Date().toISOString();
        tx.rejection_reason = reason ?? null;
        if (approve) {
          store.activePasses.push({
            user_id: tx.user_id,
            pass_type: tx.pass_type,
            starts_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
          });
        }
        store.auditLogs.unshift({
          id: `al-${Date.now()}`,
          admin_id: 'demo-admin-1',
          action: approve ? 'verify_pass_payment' : 'reject_pass_payment',
          entity_type: 'pass_transaction',
          entity_id: txId,
          details: { amount: tx.amount, pass_type: tx.pass_type },
          created_at: new Date().toISOString(),
        });
        saveDemoStore(store);
      }
      setNotice(approve ? 'Payment verified & demo pass activated.' : 'Payment rejected (demo).');
      await loadAll();
      return;
    }
    try {
      const { error: rpcErr } = await supabase.rpc('admin_verify_pass_transaction', {
        p_tx_id: txId,
        p_approve: approve,
        p_reason: reason ?? null,
      });
      if (rpcErr) throw rpcErr;
      setNotice(approve ? 'Payment verified and daily pass activated.' : 'Payment rejected.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process transaction.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSettings) return;
    setSavingSettings(true);
    setError(null);
    if (isDemoMode) {
      const store = loadDemoStore();
      store.settings = { ...formSettings };
      saveDemoStore(store);
      setNotice('Settings saved (demo).');
      await refreshSettings();
      setSavingSettings(false);
      return;
    }
    try {
      const { error: updErr } = await supabase
        .from('pricing_settings')
        .update({
          app_name: formSettings.app_name,
          customer_daily_pass_price: Number(formSettings.customer_daily_pass_price),
          rider_daily_pass_price: Number(formSettings.rider_daily_pass_price),
          free_customer_bookings_per_day: Number(formSettings.free_customer_bookings_per_day),
          pass_validity_mode: formSettings.pass_validity_mode,
          pricing_mode: formSettings.pricing_mode,
          base_delivery_fare: Number(formSettings.base_delivery_fare),
          per_km_fare: Number(formSettings.per_km_fare),
          fixed_zone_fare: Number(formSettings.fixed_zone_fare),
          dispatch_timeout_minutes: Number(formSettings.dispatch_timeout_minutes),
          cancellation_window_minutes: Number(formSettings.cancellation_window_minutes),
          upi_id: formSettings.upi_id.trim(),
          upi_payee_name: formSettings.upi_payee_name.trim(),
          enable_live_payments: formSettings.enable_live_payments,
          service_hours_text: formSettings.service_hours_text.trim(),
          support_phone: formSettings.support_phone.trim(),
        })
        .eq('id', 1);
      if (updErr) throw updErr;
      setNotice('Pricing & business settings saved.');
      await refreshSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddVillage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVillageName.trim() || !newVillageCode.trim()) return;
    if (isDemoMode) {
      const store = loadDemoStore();
      store.serviceAreas.push({
        id: `area-demo-${Date.now()}`,
        name: newVillageName.trim(),
        code: newVillageCode.trim().toUpperCase(),
        mandal: newVillageMandal.trim() || 'Elamanchili',
        district: 'Anakapalli',
        center_lat: null,
        center_lng: null,
        is_active: true,
        sort_order: store.serviceAreas.length + 1,
      });
      saveDemoStore(store);
      setNewVillageName('');
      setNewVillageCode('');
      setNotice('Village added (demo).');
      await loadAll();
      await refreshSettings();
      return;
    }
    try {
      const { error: insErr } = await supabase.from('service_areas').insert({
        name: newVillageName.trim(),
        code: newVillageCode.trim().toUpperCase(),
        mandal: newVillageMandal.trim() || 'Elamanchili',
        is_active: true,
        sort_order: areas.length + 1,
      });
      if (insErr) throw insErr;
      setNewVillageName('');
      setNewVillageCode('');
      setNotice('Village service area added.');
      await loadAll();
      await refreshSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add village.');
    }
  };

  const handleToggleVillage = async (area: ServiceArea) => {
    if (isDemoMode) {
      const store = loadDemoStore();
      const target = store.serviceAreas.find((a) => a.id === area.id);
      if (target) target.is_active = !target.is_active;
      saveDemoStore(store);
      await loadAll();
      await refreshSettings();
      return;
    }
    await supabase.from('service_areas').update({ is_active: !area.is_active }).eq('id', area.id);
    await loadAll();
    await refreshSettings();
  };

  const handleToggleSize = async (size: ParcelSize) => {
    if (isDemoMode) {
      const store = loadDemoStore();
      const target = store.parcelSizes.find((s) => s.id === size.id);
      if (target) target.is_enabled = !target.is_enabled;
      saveDemoStore(store);
      await loadAll();
      return;
    }
    await supabase.from('parcel_sizes').update({ is_enabled: !size.is_enabled }).eq('id', size.id);
    await loadAll();
  };

  const handleExportBookingsCsv = () => {
    const csv = buildCsv(
      ['Code', 'Status', 'Created At', 'Pickup', 'Drop', 'Parcel Size', 'Description', 'Fare', 'Rider'],
      bookings.map((b) => [
        b.booking_code,
        b.status,
        b.created_at,
        b.pickup_landmark,
        b.drop_landmark,
        b.parcel_size,
        b.parcel_description,
        b.estimated_delivery_fare ?? 'TBD',
        b.rider?.full_name ?? 'Unassigned',
      ]),
    );
    downloadCsvFile(`droplocal-bookings-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handleExportPaymentsCsv = () => {
    const csv = buildCsv(
      ['User', 'Phone', 'Pass Type', 'Amount', 'UTR', 'Status', 'Created At', 'Verified At'],
      transactions.map((tx) => [
        tx.profiles?.full_name ?? '',
        tx.profiles?.phone ?? '',
        tx.pass_type,
        tx.amount,
        tx.utr_number,
        tx.status,
        tx.created_at,
        tx.verified_at ?? '',
      ]),
    );
    downloadCsvFile(`droplocal-upi-passes-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handleUpdateDeletionRequest = async (id: string, status: 'processed' | 'rejected') => {
    if (isDemoMode) {
      const store = loadDemoStore();
      const target = store.deletionRequests.find((r) => r.id === id);
      if (target) target.status = status;
      saveDemoStore(store);
      setNotice(`Deletion request marked ${status} (demo).`);
      await loadAll();
      return;
    }
    const { error: err } = await supabase
      .from('account_deletion_requests')
      .update({ status })
      .eq('id', id);
    if (err) {
      setError(err.message);
      return;
    }
    setNotice(`Deletion request marked ${status}.`);
    await loadAll();
  };

  const handleOpenBookingDetails = async (booking: Booking) => {
    setSelectedBooking(booking);
    setBookingHistory([]);
    if (isDemoMode) {
      const store = loadDemoStore();
      setBookingHistory(store.history.filter((h) => h.booking_id === booking.id));
      return;
    }
    setLoadingHistory(true);
    try {
      const { data } = await supabase
        .from('booking_status_history')
        .select('*')
        .eq('booking_id', booking.id)
        .order('created_at', { ascending: true });
      setBookingHistory((data as BookingStatusHistoryItem[]) ?? []);
    } finally {
      setLoadingHistory(false);
    }
  };

  if (authLoading) return <LoadingState label="Checking admin session..." />;

  if (!user) {
    return (
      <div className="min-h-screen bg-stone-100 flex flex-col">
        <OfflineBanner />
        <div className="flex-1 flex items-center justify-center px-4 py-10">
          <form
            onSubmit={handleAdminLogin}
            className="w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4"
          >
            <div>
              <h1 className="text-xl font-bold text-stone-900">Admin Dashboard Login</h1>
              <p className="text-xs text-stone-500 mt-1">
                Authorized operators only. Admin privileges are never granted via public signup.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Admin Email</label>
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Password</label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                required
              />
            </div>
            {loginErr && <p className="text-xs text-rose-700">{loginErr}</p>}
            <button
              type="submit"
              disabled={loginBusy}
              className="w-full rounded-xl bg-teal-800 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60"
            >
              {loginBusy ? 'Signing in...' : 'Sign In as Admin'}
            </button>
            <div className="text-center">
              <Link to="/" className="text-xs text-teal-800 underline">
                Back to Customer / Rider App
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-3">
          <ShieldAlert className="h-10 w-10 text-rose-700 mx-auto" />
          <h1 className="text-lg font-bold text-stone-900">Access Denied</h1>
          <p className="text-xs text-stone-600">
            Account <strong>{profile?.email ?? user.email}</strong> does not have Admin access in{' '}
            <code>public.admin_roles</code>.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Link to="/" className="rounded-lg bg-stone-200 px-3 py-2 text-xs font-semibold text-stone-800">
              Back to App
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const approvedRiders = riders.filter((r) => r.approval_status === 'approved');
  const pendingRiders = riders.filter((r) => r.approval_status === 'pending');
  const onlineRiders = riders.filter((r) => r.approval_status === 'approved' && r.is_online);
  const activeBookings = bookings.filter((b) => ['REQUESTED', 'ACCEPTED', 'PICKED_UP'].includes(b.status));
  const completedBookings = bookings.filter((b) => b.status === 'DELIVERED');
  const cancelledBookings = bookings.filter((b) => b.status === 'CANCELLED');
  const pendingTx = transactions.filter((t) => t.status === 'pending');
  const overdueBookings = bookings.filter(
    (b) =>
      b.status === 'REQUESTED' &&
      b.dispatch_deadline_at &&
      new Date(b.dispatch_deadline_at).getTime() < Date.now(),
  );

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'riders', label: 'Riders', icon: <Bike className="h-4 w-4" />, badge: pendingRiders.length },
    { id: 'bookings', label: 'Bookings', icon: <ClipboardList className="h-4 w-4" />, badge: overdueBookings.length },
    { id: 'payments', label: 'UPI Passes', icon: <IndianRupee className="h-4 w-4" />, badge: pendingTx.length },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
    { id: 'audit', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col">
      <header className="bg-stone-900 text-white px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-sm font-bold">{settings?.app_name ?? 'DropLocal'} · Admin Console</h1>
          <p className="text-[11px] text-stone-400">Elamanchili Parcel Pickup &amp; Drop Operations</p>
        </div>
        <div className="flex items-center gap-2">
          {isDemoMode && (
            <button
              type="button"
              onClick={() => {
                resetDemoStore();
                void refreshSettings();
                void loadAll();
                setNotice('Demo sample data reset.');
              }}
              className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Reset Demo
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-800 px-2.5 py-1.5 text-xs hover:bg-stone-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-rose-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </header>
      <OfflineBanner />

      <div className="bg-white border-b border-stone-200 px-4 overflow-x-auto">
        <div className="max-w-6xl mx-auto flex gap-1 py-1.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                tab === item.id
                  ? 'bg-teal-800 text-white'
                  : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              {item.icon}
              {item.label}
              {item.badge !== undefined && item.badge > 0 && (
                <span className="ml-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-stone-950">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 space-y-4">
        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex justify-between items-center">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-emerald-700 font-bold">
              ×
            </button>
          </div>
        )}
        {error && <ErrorState message={error} onRetry={() => void loadAll()} />}

        {loading ? (
          <LoadingState label="Loading dashboard..." />
        ) : tab === 'overview' ? (
          <div className="space-y-4">
            {overdueBookings.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 flex items-center gap-2 text-xs text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  <strong>{overdueBookings.length} booking(s)</strong> have not been accepted within
                  the dispatch timeout. Open the Bookings tab to assign a rider manually.
                </span>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Total Customers', value: customerCount, accent: 'text-teal-800 border-t-teal-600' },
                { label: 'Total Riders', value: riders.length, accent: 'text-sky-800 border-t-sky-600' },
                { label: 'Pending Approvals', value: pendingRiders.length, accent: 'text-amber-800 border-t-amber-500' },
                { label: 'Online Riders', value: onlineRiders.length, accent: 'text-emerald-800 border-t-emerald-600' },
                { label: 'Active Bookings', value: activeBookings.length, accent: 'text-indigo-800 border-t-indigo-600' },
                { label: 'Completed Bookings', value: completedBookings.length, accent: 'text-emerald-800 border-t-emerald-500' },
                { label: 'Cancelled Bookings', value: cancelledBookings.length, accent: 'text-stone-700 border-t-stone-400' },
                { label: 'Pending UPI Passes', value: pendingTx.length, accent: 'text-rose-800 border-t-rose-500' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-2xl border border-stone-200 border-t-4 ${stat.accent} bg-white p-4 card-interactive animate-fade-in`}
                >
                  <p className="text-[11px] font-semibold text-stone-500">{stat.label}</p>
                  <p className={`text-2xl font-extrabold mt-1 tabular-nums ${stat.accent.split(' ')[0]}`}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-stone-900">Operational Reports</h2>
                <p className="text-xs text-stone-500">
                  Export recent bookings and manual UPI pass transactions as CSV spreadsheets.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportBookingsCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Bookings CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportPaymentsCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export UPI Passes CSV
                </button>
              </div>
            </div>
          </div>
        ) : tab === 'riders' ? (
          <div className="space-y-3">
            {signedDocUrl && (
              <div className="rounded-2xl border border-stone-300 bg-white p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <p className="text-xs font-bold">Rider ID / Profile Preview</p>
                  <button
                    type="button"
                    onClick={() => setSignedDocUrl(null)}
                    className="text-xs text-rose-700 font-semibold"
                  >
                    Close
                  </button>
                </div>
                <img
                  src={signedDocUrl.url}
                  alt="Rider ID Document"
                  className="max-h-72 rounded-xl border border-stone-200 object-contain"
                />
              </div>
            )}
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="p-3">Rider</th>
                    <th className="p-3">Vehicle</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Online</th>
                    <th className="p-3">ID Image</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {riders.map((r) => (
                    <tr key={r.user_id}>
                      <td className="p-3">
                        <p className="font-semibold text-stone-900">{r.profiles?.full_name ?? '—'}</p>
                        <p className="text-stone-500">{r.profiles?.phone}</p>
                      </td>
                      <td className="p-3 font-mono">{r.vehicle_number || '—'}</td>
                      <td className="p-3">
                        <ApprovalBadge status={r.approval_status} />
                      </td>
                      <td className="p-3">{r.is_online ? 'Yes' : 'No'}</td>
                      <td className="p-3">
                        {r.id_document_path ? (
                          <button
                            type="button"
                            onClick={() => void handleViewRiderDoc(r.user_id, r.id_document_path)}
                            className="text-teal-800 underline font-semibold"
                          >
                            View ID
                          </button>
                        ) : (
                          <span className="text-stone-400">Not uploaded</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => void handleReviewRider(r.user_id, 'approved')}
                            className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewRider(r.user_id, 'rejected')}
                            className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewRider(r.user_id, 'blocked')}
                            className="rounded-lg bg-stone-800 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Block
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : tab === 'bookings' ? (
          <div className="space-y-4">
            {selectedBooking && (
              <div className="rounded-2xl border border-teal-300 bg-white p-4 space-y-3 text-xs shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-stone-900">
                      Booking Details: <span className="font-mono">{selectedBooking.booking_code}</span>
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Created {formatDateTime(selectedBooking.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <BookingStatusBadge status={selectedBooking.status} />
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(null)}
                      className="rounded-lg border border-stone-300 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      Close
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 space-y-1">
                    <p className="font-bold text-stone-900">Pickup &amp; Sender</p>
                    <p>
                      {selectedBooking.pickup_area?.name ? `${selectedBooking.pickup_area.name} — ` : ''}
                      {selectedBooking.pickup_landmark}
                    </p>
                    <p>
                      {selectedBooking.sender_name} ·{' '}
                      <a href={`tel:${selectedBooking.sender_phone}`} className="text-teal-800 underline font-semibold">
                        {selectedBooking.sender_phone}
                      </a>
                    </p>
                    <a
                      href={getGoogleMapsNavUrl({
                        lat: selectedBooking.pickup_lat,
                        lng: selectedBooking.pickup_lng,
                        landmark: selectedBooking.pickup_landmark,
                      })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-sky-700 underline font-semibold pt-0.5"
                    >
                      Open Pickup in Google Maps
                    </a>
                  </div>

                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 space-y-1">
                    <p className="font-bold text-stone-900">Drop &amp; Receiver</p>
                    <p>
                      {selectedBooking.drop_area?.name ? `${selectedBooking.drop_area.name} — ` : ''}
                      {selectedBooking.drop_landmark}
                    </p>
                    <p>
                      {selectedBooking.receiver_name} ·{' '}
                      <a href={`tel:${selectedBooking.receiver_phone}`} className="text-teal-800 underline font-semibold">
                        {selectedBooking.receiver_phone}
                      </a>
                    </p>
                    <a
                      href={getGoogleMapsNavUrl({
                        lat: selectedBooking.drop_lat,
                        lng: selectedBooking.drop_lng,
                        landmark: selectedBooking.drop_landmark,
                      })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-sky-700 underline font-semibold pt-0.5"
                    >
                      Open Drop in Google Maps
                    </a>
                  </div>
                </div>

                <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 space-y-1">
                  <p>
                    <strong>Parcel ({selectedBooking.parcel_size}):</strong> {selectedBooking.parcel_description}
                  </p>
                  {selectedBooking.delivery_instructions && (
                    <p>
                      <strong>Instructions:</strong> {selectedBooking.delivery_instructions}
                    </p>
                  )}
                  <p>
                    <strong>Fare:</strong> {formatCurrency(selectedBooking.estimated_delivery_fare)} ({selectedBooking.pricing_mode_snapshot}) ·{' '}
                    <strong>Daily Booking:</strong> {selectedBooking.is_free_daily_booking ? 'Free first booking' : 'Covered by daily pass'}
                  </p>
                  {selectedBooking.cancellation_reason && (
                    <p className="text-rose-800">
                      <strong>Cancellation Reason:</strong> {selectedBooking.cancellation_reason}
                    </p>
                  )}
                </div>

                <div>
                  <p className="font-bold text-stone-900 mb-1.5">Status History Timeline</p>
                  {loadingHistory ? (
                    <p className="text-stone-500">Loading history...</p>
                  ) : bookingHistory.length === 0 ? (
                    <p className="text-stone-500">No status history recorded.</p>
                  ) : (
                    <div className="space-y-1 border-l-2 border-teal-200 pl-3">
                      {bookingHistory.map((h) => (
                        <div key={h.id} className="text-[11px]">
                          <span className="font-semibold text-stone-900">{h.to_status}</span>{' '}
                          <span className="text-stone-500">
                            ({h.actor_role ?? 'system'}) · {formatDateTime(h.created_at)}
                          </span>
                          {h.note && <span className="text-stone-600"> — {h.note}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="p-3">Code</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Route</th>
                    <th className="p-3">Parcel</th>
                    <th className="p-3">Fare</th>
                    <th className="p-3">Assigned Rider / Manual Dispatch</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="p-3">
                        <p className="font-mono font-bold">{b.booking_code}</p>
                        <p className="text-[10px] text-stone-500">{formatDateTime(b.created_at)}</p>
                        <button
                          type="button"
                          onClick={() => void handleOpenBookingDetails(b)}
                          className="mt-1 text-[11px] font-semibold text-teal-800 underline hover:text-teal-950"
                        >
                          View Details
                        </button>
                      </td>
                      <td className="p-3">
                        <BookingStatusBadge status={b.status} />
                      </td>
                      <td className="p-3 max-w-xs">
                        <p><strong>P:</strong> {b.pickup_landmark}</p>
                        <p><strong>D:</strong> {b.drop_landmark}</p>
                      </td>
                      <td className="p-3">
                        <span className="capitalize font-semibold">{b.parcel_size}</span> —{' '}
                        {b.parcel_description}
                      </td>
                      <td className="p-3">{formatCurrency(b.estimated_delivery_fare)}</td>
                      <td className="p-3">
                        {b.rider ? (
                          <span className="font-medium">{b.rider.full_name} ({b.rider.phone})</span>
                        ) : (
                          <span className="text-stone-400">Unassigned</span>
                        )}
                        {['REQUESTED', 'ACCEPTED'].includes(b.status) && (
                          <select
                            defaultValue=""
                            onChange={(e) => void handleAssignRider(b.id, e.target.value)}
                            className="mt-1 block w-full rounded-lg border border-stone-300 px-2 py-1 text-[11px]"
                          >
                            <option value="">Manually assign rider...</option>
                            {approvedRiders.map((r) => (
                              <option key={r.user_id} value={r.user_id}>
                                {r.profiles?.full_name ?? r.user_id} {r.is_online ? '(Online)' : '(Offline)'}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : tab === 'payments' ? (
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="p-3">User</th>
                  <th className="p-3">Pass Type</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">UTR Number</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="p-3">
                      <p className="font-semibold">{tx.profiles?.full_name ?? '—'}</p>
                      <p className="text-stone-500">{tx.profiles?.phone}</p>
                    </td>
                    <td className="p-3 capitalize font-semibold">{tx.pass_type}</td>
                    <td className="p-3 font-bold">{formatCurrency(tx.amount)}</td>
                    <td className="p-3 font-mono">{tx.utr_number}</td>
                    <td className="p-3">
                      <ApprovalBadge status={tx.status} />
                    </td>
                    <td className="p-3">
                      {tx.status === 'pending' ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleVerifyTx(tx.id, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Verify &amp; Activate
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerifyTx(tx.id, false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-stone-400">{formatDateTime(tx.verified_at)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'settings' && formSettings ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onSubmit={handleSaveSettings} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3 text-xs">
              <h2 className="text-sm font-bold text-stone-900">Business &amp; Pricing Configuration</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">App Display Name</label>
                  <input
                    type="text"
                    value={formSettings.app_name}
                    onChange={(e) => setFormSettings({ ...formSettings, app_name: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Support Phone</label>
                  <input
                    type="text"
                    value={formSettings.support_phone}
                    onChange={(e) => setFormSettings({ ...formSettings, support_phone: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Customer Pass (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={formSettings.customer_daily_pass_price}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, customer_daily_pass_price: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Rider Pass (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={formSettings.rider_daily_pass_price}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, rider_daily_pass_price: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Free Customer Bookings / Day</label>
                  <input
                    type="number"
                    min="0"
                    value={formSettings.free_customer_bookings_per_day}
                    onChange={(e) =>
                      setFormSettings({
                        ...formSettings,
                        free_customer_bookings_per_day: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Delivery Fare Mode</label>
                  <select
                    value={formSettings.pricing_mode}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, pricing_mode: e.target.value as PricingMode })
                    }
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 bg-white"
                  >
                    <option value="tbd_by_client">TBD by Client (Do not invent)</option>
                    <option value="fixed_zone">Fixed Local Fare</option>
                    <option value="distance_based">Base + Per Km</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Fixed Zone Fare (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={formSettings.fixed_zone_fare}
                    onChange={(e) =>
                      setFormSettings({ ...formSettings, fixed_zone_fare: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Base / Per Km Fare (₹)</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min="0"
                      value={formSettings.base_delivery_fare}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, base_delivery_fare: Number(e.target.value) })
                      }
                      className="w-1/2 rounded-lg border border-stone-300 px-2 py-1.5"
                      title="Base fare"
                    />
                    <input
                      type="number"
                      min="0"
                      value={formSettings.per_km_fare}
                      onChange={(e) =>
                        setFormSettings({ ...formSettings, per_km_fare: Number(e.target.value) })
                      }
                      className="w-1/2 rounded-lg border border-stone-300 px-2 py-1.5"
                      title="Per km fare"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Client UPI ID (Manual Pass Verification)</label>
                <input
                  type="text"
                  value={formSettings.upi_id}
                  onChange={(e) => setFormSettings({ ...formSettings, upi_id: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">UPI Payee Name</label>
                <input
                  type="text"
                  value={formSettings.upi_payee_name}
                  onChange={(e) => setFormSettings({ ...formSettings, upi_payee_name: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Service Hours Notice</label>
                <textarea
                  rows={2}
                  value={formSettings.service_hours_text}
                  onChange={(e) => setFormSettings({ ...formSettings, service_hours_text: e.target.value })}
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={formSettings.enable_live_payments}
                  onChange={(e) =>
                    setFormSettings({ ...formSettings, enable_live_payments: e.target.checked })
                  }
                />
                Enable Live Payments (keep OFF until client confirms rules)
              </label>
              <button
                type="submit"
                disabled={savingSettings}
                className="w-full rounded-xl bg-teal-800 py-2.5 font-bold text-white hover:bg-teal-900 disabled:opacity-60"
              >
                {savingSettings ? 'Saving...' : 'Save Configuration'}
              </button>
            </form>

            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
                <h2 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-teal-800" />
                  Villages / Service Areas
                </h2>
                <form onSubmit={handleAddVillage} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    placeholder="Village name"
                    value={newVillageName}
                    onChange={(e) => setNewVillageName(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Code (e.g. ELM-NEW)"
                    value={newVillageCode}
                    onChange={(e) => setNewVillageCode(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2 py-1.5 font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Mandal"
                    value={newVillageMandal}
                    onChange={(e) => setNewVillageMandal(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-800 px-2 py-1.5 font-semibold text-white"
                  >
                    + Add Village
                  </button>
                </form>
                <div className="divide-y divide-stone-100">
                  {areas.map((a) => (
                    <div key={a.id} className="py-2 flex items-center justify-between">
                      <span>
                        <strong>{a.name}</strong> ({a.code})
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleVillage(a)}
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          a.is_active ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {a.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2">
                <h2 className="text-sm font-bold text-stone-900">Permitted Parcel Sizes</h2>
                {sizes.map((s) => (
                  <div key={s.id} className="py-1.5 flex items-center justify-between border-b border-stone-100 last:border-0">
                    <div>
                      <p className="font-semibold">{s.label}</p>
                      <p className="text-[11px] text-stone-500">{s.max_weight_note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleSize(s)}
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        s.is_enabled ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {s.is_enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
              <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900">
                  Account Deletion Requests ({deletionRequests.length})
                </h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Phone</th>
                    <th className="p-3">Reason</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {deletionRequests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-stone-500">
                        No deletion requests.
                      </td>
                    </tr>
                  ) : (
                    deletionRequests.map((req) => (
                      <tr key={req.id}>
                        <td className="p-3 whitespace-nowrap">{formatDateTime(req.created_at)}</td>
                        <td className="p-3 font-medium">{req.email}</td>
                        <td className="p-3">{req.phone ?? '—'}</td>
                        <td className="p-3 max-w-xs">{req.reason ?? '—'}</td>
                        <td className="p-3 capitalize font-semibold">{req.status}</td>
                        <td className="p-3">
                          {req.status === 'pending' && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleUpdateDeletionRequest(req.id, 'processed')}
                                className="rounded-lg bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Mark Processed
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUpdateDeletionRequest(req.id, 'rejected')}
                                className="rounded-lg bg-rose-700 px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
              <div className="px-4 py-3 border-b border-stone-200">
                <h2 className="text-sm font-bold text-stone-900">Admin Audit Logs</h2>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="p-3">Time</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Entity</th>
                    <th className="p-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                      <td className="p-3 font-mono font-semibold">{log.action}</td>
                      <td className="p-3">{log.entity_type}</td>
                      <td className="p-3 font-mono text-[10px] text-stone-600">
                        {JSON.stringify(log.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
