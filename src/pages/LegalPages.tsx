import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isValidEmail } from '@/lib/validation';

const LegalLayout: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="min-h-screen bg-stone-50 py-8 px-4">
    <div className="max-w-2xl mx-auto">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950 mb-4"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to App
      </Link>
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <span>
            <strong>Client Legal Review Required:</strong> This page is a starter template. Confirm
            business name, contact details, governing law, and final commercial policies before Play
            Store production release.
          </span>
        </div>
        <h1 className="text-2xl font-bold text-stone-900">{title}</h1>
        <div className="text-sm text-stone-700 leading-relaxed space-y-3">{children}</div>
      </div>
    </div>
  </div>
);

export const PrivacyPolicyPage: React.FC = () => (
  <LegalLayout title="Privacy Policy">
    <p>Effective Date: Pending client confirmation</p>
    <p>
      This Privacy Policy describes how the local parcel pickup-and-drop application (working name:{' '}
      <strong>DropLocal</strong>) handles personal information in compliance with Google Play Data
      Safety requirements.
    </p>
    <h2 className="text-base font-bold text-stone-900 pt-2">Information We Collect</h2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Name, email address, and mobile number for account access and delivery coordination.</li>
      <li>Pickup and drop landmarks, optional GPS pin coordinates, and sender/receiver contacts.</li>
      <li>Rider vehicle registration number and basic ID/profile image for admin verification.</li>
      <li>Manual UPI transaction reference (UTR) numbers for daily pass verification.</li>
      <li>We do <strong>not</strong> collect Aadhaar numbers or unnecessary sensitive IDs.</li>
    </ul>
    <h2 className="text-base font-bold text-stone-900 pt-2">How We Use Information</h2>
    <ul className="list-disc pl-5 space-y-1">
      <li>To connect parcel pickup/drop requests with approved nearby delivery partners.</li>
      <li>To protect deliveries using a 4-digit backend-verified OTP.</li>
      <li>To verify manual daily pass payments and maintain operational audit logs.</li>
    </ul>
    <h2 className="text-base font-bold text-stone-900 pt-2">Data Sharing &amp; Security</h2>
    <p>
      Data is stored securely in Supabase PostgreSQL with Row Level Security (RLS). Rider ID images
      are stored in a private bucket accessible only to the rider and authorized admins. Customer
      contact details are restricted to the assigned rider for active bookings.
    </p>
    <h2 className="text-base font-bold text-stone-900 pt-2">Account Deletion</h2>
    <p>
      You can request account and data deletion anytime at{' '}
      <Link to="/delete-account" className="text-teal-800 underline font-medium">
        /delete-account
      </Link>
      .
    </p>
  </LegalLayout>
);

export const TermsPage: React.FC = () => (
  <LegalLayout title="Terms & Conditions">
    <p>
      This service strictly facilitates hyperlocal parcel pickup and drop between Elamanchili and
      nearby villages. It is <strong>not</strong> a food delivery, grocery delivery, e-commerce,
      passenger ride, or long-distance courier service.
    </p>
    <ul className="list-disc pl-5 space-y-1">
      <li>
        Service fulfilment depends on the availability of approved, online riders with an active
        daily pass. Availability is not guaranteed 24/7.
      </li>
      <li>
        Daily platform pass fees (configurable by admin) are separate from actual parcel delivery
        transportation charges.
      </li>
      <li>
        Senders must truthfully describe parcel contents and must not send prohibited items.
      </li>
      <li>
        Receivers must verify delivery using the 4-digit OTP before handing over completion.
      </li>
    </ul>
  </LegalLayout>
);

export const RestrictionsPage: React.FC = () => (
  <LegalLayout title="Permitted & Prohibited Parcels">
    <h2 className="text-base font-bold text-emerald-900">Permitted Examples</h2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Forgotten keys, ID cards, chargers, and personal items.</li>
      <li>Office documents, envelopes, and books.</li>
      <li>Sealed small, medium, or permitted large packages safe to carry on a two-wheeler.</li>
    </ul>
    <h2 className="text-base font-bold text-rose-900 pt-2">Strictly Prohibited Items</h2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Illegal substances, weapons, explosives, fireworks, or hazardous chemicals.</li>
      <li>Flammable liquids, gas cylinders, or leaking containers.</li>
      <li>Alcohol, tobacco, or restricted pharmaceuticals without valid authorization.</li>
      <li>Cash, high-value jewelry, or live animals.</li>
    </ul>
  </LegalLayout>
);

export const RefundPolicyPage: React.FC = () => (
  <LegalLayout title="Cancellation & Refund Policy (Template)">
    <p>
      Final cancellation charges and refund rules are pending confirmation by the service operator.
    </p>
    <ul className="list-disc pl-5 space-y-1">
      <li>
        Customers may cancel eligible bookings while in <strong>REQUESTED</strong> status or within
        the admin-configured cancellation window after acceptance.
      </li>
      <li>Once a parcel is marked <strong>PICKED UP</strong>, cancellation is blocked in-app.</li>
      <li>
        Manual UPI pass payments are verified by admin; rejected/duplicate UTR submissions must be
        resolved directly with operator support.
      </li>
    </ul>
  </LegalLayout>
);

export const DeleteAccountPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError('Enter the email address registered with your account.');
      return;
    }
    setSubmitting(true);
    try {
      const { error: err } = await supabase.from('account_deletion_requests').insert({
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        reason: reason.trim() || null,
      });
      if (err) throw err;
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LegalLayout title="Request Account Deletion">
      <p>
        Submit this form to request permanent deletion of your account and associated personal data
        (subject to any legally required transaction audit retention).
      </p>
      {done ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-2.5 text-emerald-900">
          <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Deletion Request Received</p>
            <p className="text-xs mt-1">
              Our admin team will verify ownership and process your deletion request.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 pt-2">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Registered Email *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Registered Mobile Number (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Reason (optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
          {error && <p className="text-xs text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit Deletion Request'}
          </button>
        </form>
      )}
    </LegalLayout>
  );
};
