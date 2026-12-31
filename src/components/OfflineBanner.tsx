import React from 'react';
import { WifiOff, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase';
import { InstallPromptBanner } from '@/components/InstallPromptBanner';

export const OfflineBanner: React.FC = () => {
  const { isOnline } = useAuth();

  return (
    <>
      <InstallPromptBanner />
      {!isSupabaseConfigured && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>Setup required:</strong> Add <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env</code> to connect your Supabase
            backend.
          </span>
        </div>
      )}
      {!isOnline && (
        <div className="bg-rose-700 text-white px-4 py-2 text-xs font-medium flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>No internet connection. Entered form details are kept until you reconnect.</span>
        </div>
      )}
    </>
  );
};
