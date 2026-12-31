import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { PricingSettings, RiderProfile, ServiceArea, UserProfile } from '@/types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  riderProfile: RiderProfile | null;
  isAdmin: boolean;
  settings: PricingSettings | null;
  serviceAreas: ServiceArea[];
  loading: boolean;
  isOnline: boolean;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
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
    if (!isSupabaseConfigured) return;
    const [settingsRes, areasRes] = await Promise.all([
      supabase.from('pricing_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('service_areas').select('*').order('sort_order', { ascending: true }),
    ]);
    if (settingsRes.data) setSettings(settingsRes.data as PricingSettings);
    if (areasRes.data) setServiceAreas(areasRes.data as ServiceArea[]);
  }, []);

  const loadUserData = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured) return;
    const [profRes, adminRes, riderRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('admin_roles').select('user_id').eq('user_id', userId).maybeSingle(),
      supabase.from('rider_profiles').select('*').eq('user_id', userId).maybeSingle(),
    ]);
    if (profRes.data) setProfile(profRes.data as UserProfile);
    setIsAdmin(Boolean(adminRes.data));
    setRiderProfile((riderRes.data as RiderProfile) ?? null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await loadUserData(session.user.id);
    }
  }, [session?.user?.id, loadUserData]);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      if (!isSupabaseConfigured) {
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

    init();

    if (!isSupabaseConfigured) return;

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
  }, [loadUserData, refreshSettings]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setRiderProfile(null);
    setIsAdmin(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        riderProfile,
        isAdmin,
        settings,
        serviceAreas,
        loading,
        isOnline,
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
