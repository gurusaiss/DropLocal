import React from 'react';
import { LogOut, Package } from 'lucide-react';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useAuth } from '@/lib/auth';

export interface MobileTab {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface MobileShellProps {
  title: string;
  subtitle?: string;
  tabs: MobileTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  children: React.ReactNode;
}

export const MobileShell: React.FC<MobileShellProps> = ({
  title,
  subtitle,
  tabs,
  activeTab,
  onTabChange,
  children,
}) => {
  const { signOut, settings } = useAuth();
  const appName = settings?.app_name ?? (import.meta.env.VITE_APP_NAME as string | undefined) ?? 'DropLocal';

  return (
    <div className="min-h-screen bg-stone-50 flex flex-col">
      <header className="sticky top-0 z-30 bg-teal-800 text-white safe-top shadow-xs">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-teal-700 border border-teal-600 flex items-center justify-center shrink-0">
              <Package className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold leading-tight truncate">{title || appName}</h1>
              {subtitle && <p className="text-[11px] text-teal-100 truncate">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-700/80 px-2.5 py-1.5 text-xs font-medium text-teal-50 hover:bg-teal-600 shrink-0"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
        <OfflineBanner />
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-4 pb-24">{children}</main>

      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 safe-bottom">
        <div className="max-w-lg mx-auto grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex flex-col items-center justify-center py-2.5 px-1 text-[11px] font-semibold transition-colors ${
                  active ? 'text-teal-800 bg-teal-50/70' : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                <span className="mb-0.5">{tab.icon}</span>
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
