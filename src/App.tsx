import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/auth';
import { LoadingState } from '@/components/LoadingState';
import { AuthPage } from '@/pages/AuthPage';
import { CustomerDashboard } from '@/pages/customer/CustomerDashboard';
import { RiderDashboard } from '@/pages/rider/RiderDashboard';
import {
  DeleteAccountPage,
  PrivacyPolicyPage,
  RefundPolicyPage,
  RestrictionsPage,
  TermsPage,
} from '@/pages/LegalPages';

const AdminDashboard = lazy(() =>
  import('@/pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

const HomeRouter: React.FC = () => {
  const { user, profile, isAdmin, loading } = useAuth();

  if (loading) return <LoadingState label="Starting DropLocal..." />;
  if (!user) return <AuthPage />;
  if (isAdmin) return <Navigate to="/admin" replace />;
  if (profile?.role === 'rider') return <RiderDashboard />;
  return <CustomerDashboard />;
};

export const App: React.FC = () => (
  <AuthProvider>
    <BrowserRouter>
      <Suspense fallback={<LoadingState label="Loading page..." />}>
        <Routes>
          <Route path="/" element={<HomeRouter />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/restrictions" element={<RestrictionsPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </AuthProvider>
);

export default App;
