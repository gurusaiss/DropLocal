import { supabase } from '@/lib/supabase';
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
