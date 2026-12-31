import React from 'react';
import type { BookingStatus, RiderApprovalStatus, TransactionStatus } from '@/types/database';

const BOOKING_STYLES: Record<BookingStatus, string> = {
  REQUESTED: 'bg-amber-100 text-amber-900 border-amber-200',
  ACCEPTED: 'bg-sky-100 text-sky-900 border-sky-200',
  PICKED_UP: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  DELIVERED: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  CANCELLED: 'bg-stone-200 text-stone-700 border-stone-300',
  EXPIRED: 'bg-rose-100 text-rose-800 border-rose-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
};

const BOOKING_LABELS: Record<BookingStatus, string> = {
  REQUESTED: 'Requested',
  ACCEPTED: 'Accepted',
  PICKED_UP: 'Picked Up',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  REJECTED: 'Rejected',
};

export const BookingStatusBadge: React.FC<{ status: BookingStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${BOOKING_STYLES[status]}`}
  >
    {BOOKING_LABELS[status]}
  </span>
);

const APPROVAL_STYLES: Record<RiderApprovalStatus | TransactionStatus, string> = {
  pending: 'bg-amber-100 text-amber-900 border-amber-200',
  approved: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  verified: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-900 border-rose-200',
  blocked: 'bg-stone-800 text-white border-stone-900',
};

export const ApprovalBadge: React.FC<{ status: RiderApprovalStatus | TransactionStatus }> = ({
  status,
}) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${APPROVAL_STYLES[status]}`}
  >
    {status}
  </span>
);
