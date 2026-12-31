import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bike, MapPin, Package, PhoneCall, Shield, ShieldCheck } from 'lucide-react';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { isValidEmail, isValidIndianPhone, isValidVehicleNumber, normalizeIndianPhone } from '@/lib/validation';

export const AuthPage: React.FC = () => {
  const { settings, isDemoMode, demoLogin } = useAuth();
  const appName = settings?.app_name ?? (import.meta.env.VITE_APP_NAME as string | undefined) ?? 'DropLocal';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<'customer' | 'rider'>('customer');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (isDemoMode) {
      demoLogin(mode === 'register' ? role : role, email || undefined, fullName || undefined);
      return;
    }

    if (!isSupabaseConfigured) {
      setError('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.');
      return;
    }

    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!isValidIndianPhone(phone)) {
        setError('Please enter a valid 10-digit Indian mobile number.');
        return;
      }
      if (role === 'rider' && !isValidVehicleNumber(vehicleNumber)) {
        setError('Please enter a valid vehicle registration number (e.g., AP31AB1234).');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signInErr) throw signInErr;
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: normalizeIndianPhone(phone),
              role, // trigger strictly enforces only 'customer' or 'rider'
              vehicle_number: role === 'rider' ? vehicleNumber.trim().toUpperCase() : '',
            },
          },
        });
        if (signUpErr) throw signUpErr;
        if (!data.session) {
          setMessage('Account created! Please check your email to confirm your account, then sign in.');
          setMode('login');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <OfflineBanner />

      <div className="flex-1 flex flex-col justify-center px-4 py-8 max-w-md mx-auto w-full animate-fade-in">
        <div className="mb-6 text-center">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-md shadow-teal-900/15 mb-3">
            <Package className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold text-stone-900 tracking-tight">{appName}</h1>
          <p className="text-xs font-semibold text-teal-800 mt-1">
            Hyperlocal Parcel Pickup &amp; Drop · Elamanchili &amp; Nearby Villages
          </p>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-semibold text-stone-700">
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-stone-200 px-2.5 py-1 shadow-xs">
              <MapPin className="h-3 w-3 text-teal-700" />
              Village-to-Village
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-stone-200 px-2.5 py-1 shadow-xs">
              <ShieldCheck className="h-3 w-3 text-emerald-700" />
              4-Digit OTP
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-stone-200 px-2.5 py-1 shadow-xs">
              <PhoneCall className="h-3 w-3 text-sky-700" />
              Direct Call
            </span>
          </div>

          <p className="text-[11px] text-stone-500 mt-2.5 max-w-xs mx-auto leading-relaxed">
            For keys, documents &amp; permitted local parcels only — never food, grocery, or passenger rides.
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          {isDemoMode && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-teal-950">Try Instant Demo Mode</p>
                <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-bold text-white">
                  Live Sample Data
                </span>
              </div>
              <p className="text-[11px] text-teal-800 leading-snug">
                Tap a role below — or enter any email &amp; password — to explore every screen with
                Elamanchili sample bookings.
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => demoLogin('customer')}
                  className="flex flex-col items-center gap-1 rounded-xl bg-white border border-teal-200 py-2.5 px-1 text-[11px] font-bold text-teal-900 hover:bg-teal-700 hover:text-white hover:border-teal-700 shadow-xs"
                >
                  <Package className="h-4 w-4" />
                  Customer
                </button>
                <button
                  type="button"
                  onClick={() => demoLogin('rider')}
                  className="flex flex-col items-center gap-1 rounded-xl bg-white border border-sky-200 py-2.5 px-1 text-[11px] font-bold text-sky-900 hover:bg-sky-700 hover:text-white hover:border-sky-700 shadow-xs"
                >
                  <Bike className="h-4 w-4" />
                  Rider
                </button>
                <button
                  type="button"
                  onClick={() => demoLogin('admin')}
                  className="flex flex-col items-center gap-1 rounded-xl bg-white border border-stone-300 py-2.5 px-1 text-[11px] font-bold text-stone-900 hover:bg-stone-900 hover:text-white hover:border-stone-900 shadow-xs"
                >
                  <Shield className="h-4 w-4" />
                  Admin
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                mode === 'login' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                mode === 'register' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    I want to join as
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole('customer')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                        role === 'customer'
                          ? 'border-teal-700 bg-teal-50 text-teal-900'
                          : 'border-stone-200 bg-white text-stone-600'
                      }`}
                    >
                      <Package className="h-4 w-4" />
                      Customer
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('rider')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition-colors ${
                        role === 'rider'
                          ? 'border-teal-700 bg-teal-50 text-teal-900'
                          : 'border-stone-200 bg-white text-stone-600'
                      }`}
                    >
                      <Bike className="h-4 w-4" />
                      Delivery Partner
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Srinivas Rao"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Mobile Number (10 digits)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g., 9876543210"
                    className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                    required
                  />
                </div>

                {role === 'rider' && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Vehicle Registration Number
                    </label>
                    <input
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                      placeholder="e.g., AP31AB1234"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-mono uppercase focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                      required
                    />
                    <p className="text-[11px] text-stone-500 mt-1">
                      After signup, upload your ID/profile photo for admin approval. No Aadhaar required.
                    </p>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Email Address</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Password</label>
              <input
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                required
              />
            </div>

            {error && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                {error}
              </p>
            )}
            {message && (
              <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="text-[10px] text-center text-stone-500">
            MVP uses email/password auth to avoid mandatory TRAI SMS DLT charges (₹5,900/yr) during pilot.
            Mobile number is used strictly for parcel coordination.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-stone-600">
          <Link to="/privacy" className="hover:text-teal-800 underline">
            Privacy Policy
          </Link>
          <Link to="/terms" className="hover:text-teal-800 underline">
            Terms
          </Link>
          <Link to="/restrictions" className="hover:text-teal-800 underline">
            Parcel Rules
          </Link>
          <Link to="/delete-account" className="hover:text-teal-800 underline">
            Delete Account
          </Link>
          <Link to="/admin" className="inline-flex items-center gap-1 hover:text-teal-800 underline">
            <Shield className="h-3 w-3" />
            Admin
          </Link>
        </div>
      </div>
    </div>
  );
};
