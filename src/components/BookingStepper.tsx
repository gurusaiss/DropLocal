import React from 'react';
import { Check, XCircle } from 'lucide-react';
import type { BookingStatus } from '@/types/database';

const STEPS: { key: BookingStatus; label: string }[] = [
  { key: 'REQUESTED', label: 'Requested' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'DELIVERED', label: 'Delivered' },
];

const ORDER: Record<BookingStatus, number> = {
  REQUESTED: 0,
  ACCEPTED: 1,
  PICKED_UP: 2,
  DELIVERED: 3,
  CANCELLED: -1,
  EXPIRED: -1,
  REJECTED: -1,
};

export const BookingStepper: React.FC<{ status: BookingStatus }> = ({ status }) => {
  const currentIdx = ORDER[status] ?? -1;

  if (currentIdx === -1) {
    return (
      <div className="flex items-center gap-1.5 rounded-lg bg-stone-100 border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-600">
        <XCircle className="h-3.5 w-3.5 text-stone-500 shrink-0" />
        <span>Booking {status.toLowerCase()}</span>
      </div>
    );
  }

  return (
    <ol className="flex items-center w-full py-1" aria-label="Parcel delivery progress">
      {STEPS.map((step, idx) => {
        const done = idx < currentIdx || status === 'DELIVERED';
        const active = idx === currentIdx && status !== 'DELIVERED';

        return (
          <li
            key={step.key}
            className={`flex items-center ${idx < STEPS.length - 1 ? 'flex-1' : ''}`}
          >
            <div className="flex flex-col items-center gap-1">
              <div
                className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold border transition-colors ${
                  done
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : active
                      ? 'bg-teal-700 border-teal-700 text-white ring-4 ring-teal-100'
                      : 'bg-white border-stone-300 text-stone-400'
                }`}
              >
                {done ? <Check className="h-3 w-3 stroke-[3]" /> : idx + 1}
              </div>
              <span
                className={`text-[10px] leading-none whitespace-nowrap ${
                  done || active ? 'font-bold text-stone-800' : 'text-stone-400 font-medium'
                }`}
              >
                {step.label}
              </span>
            </div>
            {idx < STEPS.length - 1 && (
              <div
                className={`h-0.5 flex-1 mx-1.5 -mt-3.5 rounded-full transition-colors ${
                  idx < currentIdx ? 'bg-emerald-500' : 'bg-stone-200'
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
};
