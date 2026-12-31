import React from 'react';
import { Loader2, RefreshCw, AlertCircle, PackageOpen } from 'lucide-react';

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading...' }) => (
  <div className="flex flex-col items-center justify-center py-12 px-4 text-stone-500">
    <Loader2 className="h-6 w-6 animate-spin text-teal-700 mb-2" />
    <p className="text-sm">{label}</p>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white py-10 px-5 text-center">
    <PackageOpen className="h-8 w-8 text-stone-400 mb-2" />
    <p className="text-sm font-semibold text-stone-800">{title}</p>
    {description && <p className="text-xs text-stone-500 mt-1 max-w-xs">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
    <div className="flex items-start gap-2.5">
      <AlertCircle className="h-5 w-5 shrink-0 text-rose-700 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        )}
      </div>
    </div>
  </div>
);
