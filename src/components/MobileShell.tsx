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
    <div className="min-h-screen bg-stone-100/80 flex flex-col">
      <header className="sticky top-0 z-30 bg-teal-800 text-white safe-top shadow-sm">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-teal-700 border border-teal-500/50 flex items-center justify-center shrink-0 shadow-xs">
              <Package className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[15px] font-extrabold tracking-tight leading-tight truncate">
                {title || appName}
              </h1>
              {subtitle && <p className="text-[11px] text-teal-100/95 truncate">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-900/60 border border-teal-600/50 px-3 py-1.5 text-xs font-semibold text-teal-50 hover:bg-teal-900 shrink-0 min-h-[36px]"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
        <OfflineBanner />
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 pt-4 pb-24 animate-fade-in">
        {children}
      </main>

      <nav
        className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-stone-200 shadow-[0_-2px_10px_rgba(0,0,0,0.04)] safe-bottom"
        aria-label="Primary navigation"
      >
        <div
          className="max-w-lg mx-auto grid"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center py-2.5 px-1 text-[11px] min-h-[56px] ${
                  active
                    ? 'text-teal-800 font-bold bg-teal-50/50'
                    : 'text-stone-500 font-medium hover:text-stone-800 hover:bg-stone-50'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-5 h-0.5 rounded-b-full bg-teal-700" />
                )}
                <span className={`mb-0.5 ${active ? 'scale-105' : ''} transition-transform`}>
                  {tab.icon}
                </span>
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
