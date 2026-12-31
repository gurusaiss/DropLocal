import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { loadDemoStore, saveDemoStore } from '@/lib/demoData';
import type { PassType } from '@/types/database';

/**
 * Payment Adapter Interface
 * MVP uses Manual UPI verification.
 * Future Razorpay integration can implement this same interface without changing UI flows.
 */
export interface PaymentSubmissionResult {
  transaction_id: string;
  amount: number;
  status: 'pending' | 'verified';
  utr_number: string;
}

export async function submitManualUpiPassPayment(
  passType: PassType,
  utrNumber: string,
): Promise<PaymentSubmissionResult> {
  if (!isSupabaseConfigured) {
    const store = loadDemoStore();
    const cleanUtr = utrNumber.trim().toUpperCase();
    const amount =
      passType === 'rider'
        ? store.settings.rider_daily_pass_price
        : store.settings.customer_daily_pass_price;
    const txId = `tx-demo-${Date.now()}`;
    store.transactions.unshift({
      id: txId,
      user_id: passType === 'rider' ? 'demo-rider-1' : 'demo-customer-1',
      pass_type: passType,
      amount,
      payment_method: 'manual_upi',
      utr_number: cleanUtr,
      gateway_payment_id: null,
      status: 'pending',
      verified_by: null,
      verified_at: null,
      rejection_reason: null,
      created_at: new Date().toISOString(),
      profiles: {
        full_name: passType === 'rider' ? 'Srinivas Rao' : 'Ramesh Babu',
        phone: passType === 'rider' ? '9848011223' : '9876543210',
        email: passType === 'rider' ? 'rider@droplocal.demo' : 'customer@droplocal.demo',
      },
    });
    saveDemoStore(store);
    return { transaction_id: txId, amount, status: 'pending', utr_number: cleanUtr };
  }

  const { data, error } = await supabase.rpc('submit_pass_transaction', {
    p_pass_type: passType,
    p_utr_number: utrNumber.trim().toUpperCase(),
  });
  if (error) throw error;
  return data as PaymentSubmissionResult;
}

export interface RazorpayCheckoutStub {
  enabled: false;
  note: string;
}

export const RAZORPAY_STATUS: RazorpayCheckoutStub = {
  enabled: false,
  note: 'Razorpay automated payments are disabled in the initial release. Manual UPI verification is active.',
};
