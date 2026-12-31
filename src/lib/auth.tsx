import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { DEMO_USERS, loadDemoStore, saveDemoStore } from '@/lib/demoData';
import type { PricingSettings, RiderProfile, ServiceArea, UserProfile, UserRole } from '@/types/database';

const DEMO_ROLE_STORAGE_KEY = 'droplocal_demo_active_role';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  riderProfile: RiderProfile | null;
  isAdmin: boolean;
  isDemoMode: boolean;
  settings: PricingSettings | null;
  serviceAreas: ServiceArea[];
  loading: boolean;
  isOnline: boolean;
  demoLogin: (role: UserRole, customEmail?: string, customName?: string) => void;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isDemoMode = !isSupabaseConfigured;
  const [session, setSession] = useState<Session | null>(null);
  const [demoUser, setDemoUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [riderProfile, setRiderProfile] = useState<RiderProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [settings, setSettings] = useState<PricingSettings | null>(null);
  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshSettings = useCallback(async () => {
    if (isDemoMode) {
      const store = loadDemoStore();
      setSettings(store.settings);
      setServiceAreas(store.serviceAreas);
      return;
    }
    const [settingsRes, areasRes] = await Promise.all([
      supabase.from('pricing_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('service_areas').select('*').order('sort_order', { ascending: true }),
    ]);
    if (settingsRes.data) setSettings(settingsRes.data as PricingSettings);
    if (areasRes.data) setServiceAreas(areasRes.data as ServiceArea[]);
  }, [isDemoMode]);

  const demoLogin = useCallback(
    (role: UserRole, customEmail?: string, customName?: string) => {
      const base = DEMO_USERS[role];
      const store = loadDemoStore();
      const nextProfile: UserProfile = {
        ...base,
        email: customEmail?.trim() || base.email,
        full_name: customName?.trim() || base.full_name,
      };
      setDemoUser({
        id: nextProfile.id,
        email: nextProfile.email ?? undefined,
      } as User);
      setProfile(nextProfile);
      setIsAdmin(role === 'admin');
      setSettings(store.settings);
      setServiceAreas(store.serviceAreas);
      if (role === 'rider') {
        const found = store.riders.find((r) => r.user_id === 'demo-rider-1');
        setRiderProfile(found ?? null);
      } else {
        setRiderProfile(null);
      }
      try {
        localStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
      } catch {
        // ignore
      }
      saveDemoStore(store);
    },
    [],
  );

  const loadUserData = useCallback(async (userId: string) => {
    if (isDemoMode) return;
    const [profRes, adminRes, riderRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('admin_roles').select('user_id').eq('user_id', userId).maybeSingle(),
      supabase.from('rider_profiles').select('*').eq('user_id', userId).maybeSingle(),
    ]);
    if (profRes.data) setProfile(profRes.data as UserProfile);
    setIsAdmin(Boolean(adminRes.data));
    setRiderProfile((riderRes.data as RiderProfile) ?? null);
  }, [isDemoMode]);

  const refreshProfile = useCallback(async () => {
    if (isDemoMode) {
      const store = loadDemoStore();
      setSettings(store.settings);
      setServiceAreas(store.serviceAreas);
      if (profile?.role === 'rider') {
        const found = store.riders.find((r) => r.user_id === 'demo-rider-1');
        setRiderProfile(found ?? null);
      }
      return;
    }
    if (session?.user?.id) {
      await loadUserData(session.user.id);
    }
  }, [isDemoMode, profile?.role, session?.user?.id, loadUserData]);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      if (isDemoMode) {
        const store = loadDemoStore();
        setSettings(store.settings);
        setServiceAreas(store.serviceAreas);
        try {
          const savedRole = localStorage.getItem(DEMO_ROLE_STORAGE_KEY) as UserRole | null;
          if (savedRole === 'customer' || savedRole === 'rider' || savedRole === 'admin') {
            demoLogin(savedRole);
          }
        } catch {
          // ignore
        }
        if (mounted) setLoading(false);
        return;
      }

      try {
        await refreshSettings();
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(data.session);
        if (data.session?.user?.id) {
          await loadUserData(data.session.user.id);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void init();

    if (isDemoMode) return;

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user?.id) {
        void loadUserData(nextSession.user.id);
      } else {
        setProfile(null);
        setRiderProfile(null);
        setIsAdmin(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [isDemoMode, demoLogin, loadUserData, refreshSettings]);

  const signOut = useCallback(async () => {
    if (isDemoMode) {
      try {
        localStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
      } catch {
        // ignore
      }
      setDemoUser(null);
      setProfile(null);
      setRiderProfile(null);
      setIsAdmin(false);
      return;
    }
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setRiderProfile(null);
    setIsAdmin(false);
  }, [isDemoMode]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: isDemoMode ? demoUser : session?.user ?? null,
        profile,
        riderProfile,
        isAdmin,
        isDemoMode,
        settings,
        serviceAreas,
        loading,
        isOnline,
        demoLogin,
        refreshProfile,
        refreshSettings,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
