import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Clock, Copy, Check, IndianRupee, ShieldCheck } from 'lucide-react';
import { buildUpiUri, formatCurrency, formatDateTime } from '@/lib/pricing';
import { submitManualUpiPassPayment } from '@/lib/payments';
import { isValidUtr } from '@/lib/validation';
import type { PassSummary, PassType, PricingSettings } from '@/types/database';

interface UpiPassCardProps {
  passType: PassType;
  summary: PassSummary | null;
  settings: PricingSettings | null;
  onSubmitted: () => Promise<void>;
}

export const UpiPassCard: React.FC<UpiPassCardProps> = ({
  passType,
  summary,
  settings,
  onSubmitted,
}) => {
  const [utr, setUtr] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const amount =
    summary?.pass_price ??
    (passType === 'rider'
      ? settings?.rider_daily_pass_price ?? 19
      : settings?.customer_daily_pass_price ?? 10);

  const upiId = settings?.upi_id ?? 'CONFIGURE_CLIENT_UPI@upi';
  const payeeName = settings?.upi_payee_name ?? 'Client Business Name';
  const isPlaceholderUpi = upiId.toUpperCase().includes('CONFIGURE_CLIENT');
  const upiUri = buildUpiUri({
    upiId,
    payeeName,
    amount,
    note: `${passType === 'rider' ? 'Rider' : 'Customer'} Daily Pass`,
  });

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isValidUtr(utr)) {
      setError('Enter a valid alphanumeric UTR / reference number (6–40 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await submitManualUpiPassPayment(passType, utr);
      setUtr('');
      setSuccess('Payment reference submitted! Your pass will activate after admin verification.');
      await onSubmitted();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to submit payment reference.';
      setError(msg.includes('unique') ? 'This UTR number has already been submitted.' : msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-stone-900">
            {passType === 'rider' ? 'Rider Daily Pass' : 'Customer Daily Pass'}
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            {passType === 'rider'
              ? 'Platform fee for accepting eligible parcel bookings during the active pass period.'
              : `First ${summary?.free_bookings_per_day ?? settings?.free_customer_bookings_per_day ?? 1} booking/day is free. Daily pass unlocks additional bookings.`}
          </p>
        </div>
        <div className="shrink-0 rounded-xl bg-teal-50 border border-teal-200 px-3 py-1.5 text-center">
          <div className="flex items-center justify-center text-teal-900 font-bold text-lg leading-none">
            <IndianRupee className="h-4 w-4" />
            {formatCurrency(amount).replace('₹', '')}
          </div>
          <span className="text-[10px] font-medium text-teal-700">/ day</span>
        </div>
      </div>

      {summary?.has_active_pass && summary.active_pass && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs text-emerald-950">
            <p className="font-semibold">Pass Active</p>
            <p className="mt-0.5">Valid until {formatDateTime(summary.active_pass.expires_at)}</p>
          </div>
        </div>
      )}

      {!summary?.has_active_pass && summary?.pending_transaction && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5">
          <Clock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950">
            <p className="font-semibold">Verification Pending</p>
            <p className="mt-0.5">
              UTR <span className="font-mono font-semibold">{summary.pending_transaction.utr_number}</span>{' '}
              ({formatCurrency(summary.pending_transaction.amount)}) submitted on{' '}
              {formatDateTime(summary.pending_transaction.created_at)}. Waiting for admin approval.
            </p>
          </div>
        </div>
      )}

      {!summary?.has_active_pass && (
        <div className="space-y-4">
          {!settings?.enable_live_payments && (
            <div className="rounded-lg bg-stone-100 border border-stone-200 px-3 py-2 text-[11px] text-stone-700">
              <strong>Pilot / Test Mode:</strong> Live commercial payments are disabled until the
              client confirms final pricing and UPI details.
            </div>
          )}

          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 flex flex-col sm:flex-row items-center gap-4">
            <div className="rounded-xl bg-white p-2 border border-stone-200 shadow-xs">
              <QRCodeSVG value={upiUri} size={118} includeMargin={false} />
            </div>
            <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
              <p className="text-xs font-semibold text-stone-800">Step 1: Pay via UPI</p>
              <p className="text-[11px] text-stone-600">{payeeName}</p>
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-2.5 py-1 text-xs font-mono text-stone-900">
                <span className="truncate max-w-[180px]">{upiId}</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="text-teal-700 hover:text-teal-900"
                  title="Copy UPI ID"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              {isPlaceholderUpi && (
                <p className="text-[10px] text-rose-700 font-medium">
                  Placeholder UPI ID — Admin must configure the real client UPI ID in Settings.
                </p>
              )}
              <p className="text-[11px] text-stone-500">
                {settings?.upi_instructions ??
                  'Pay the pass amount and enter your 12-digit UTR / reference number below.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Step 2: Enter UTR / Transaction Reference Number
              </label>
              <input
                type="text"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="e.g., 432198765432"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-mono uppercase focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
                required
              />
            </div>

            {error && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                {error}
              </p>
            )}
            {success && (
              <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                {success}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Payment for Admin Verification'}
            </button>
          </form>

          <p className="text-[11px] text-stone-500">
            Note: The daily pass fee is a platform fee only. Actual parcel delivery charges are
            separate and configured separately.
          </p>
        </div>
      )}
    </div>
  );
};
