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
        <div className="bg-sky-50 border-b border-sky-200 px-4 py-1.5 text-[11px] text-sky-950 flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-sky-700" />
          <span>
            <strong>Demo Preview Mode:</strong> Using local Elamanchili sample data (no Supabase
            connected yet). Add <code>VITE_SUPABASE_URL</code> &amp;{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> for live backend.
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
