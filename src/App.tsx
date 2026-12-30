import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import AuthPortalPage from './pages/AuthPortalPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import PrivacyConsentBanner from './components/PrivacyConsentBanner';
import DocumentMeta from './components/DocumentMeta';
import ToastStack from './components/motion/ToastStack';
import SkeletonHandoff from './components/motion/SkeletonHandoff';

const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const DashboardLayout = lazy(() => import('./components/DashboardLayout'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const InsightsPage = lazy(() => import('./pages/InsightsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const PremiumPage = lazy(() => import('./pages/PremiumPage'));
const SupportPage = lazy(() => import('./pages/SupportPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AdminLayout = lazy(() => import('./components/AdminLayout'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AdminRevenuePage = lazy(() => import('./pages/AdminRevenuePage'));
const AdminSettingsPage = lazy(() => import('./pages/AdminSettingsPage'));
const AdminDatabasePage = lazy(() => import('./pages/AdminDatabasePage'));
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const GoalsPage = lazy(() => import('./pages/GoalsPage'));
const ExportPage = lazy(() => import('./pages/ExportPage'));
const PortfolioPage = lazy(() => import('./pages/PortfolioPage'));
const ManualEntryPage = lazy(() => import('./pages/ManualEntryPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useFinance();
  if (isLoading) {
    return <SkeletonHandoff variant="workspace" />;
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, data, isLoading } = useFinance();
  if (isLoading) {
    return <SkeletonHandoff variant="workspace" />;
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  const adminEmail = (import.meta.env.VITE_ADMIN_EMAIL || 'finsight27@gmail.com').toLowerCase();
  const isAuthorized = (data.isAdmin || data.userEmail.toLowerCase() === adminEmail);
  if (!isAuthorized) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <FinanceProvider>
      <BrowserRouter>
        <DocumentMeta />
        <Suspense fallback={<SkeletonHandoff variant="workspace" />}>
        <Routes>
          <Route path="/login" element={<AuthPortalPage defaultMode="login" />} />
          <Route path="/signup" element={<AuthPortalPage defaultMode="signup" />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/legal" element={<LegalPage />} />
          <Route path="/terms" element={<Navigate to="/legal#terms" replace />} />
          <Route path="/privacy" element={<Navigate to="/legal#privacy" replace />} />
          <Route path="/dmca" element={<Navigate to="/legal#dmca" replace />} />
          <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="revenue" element={<AdminRevenuePage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="database" element={<AdminDatabasePage />} />
          </Route>
          <Route path="/" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="insights" element={<InsightsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="premium" element={<PremiumPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="support" element={<SupportPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="goals" element={<GoalsPage />} />
            <Route path="export" element={<ExportPage />} />
            <Route path="portfolio" element={<PortfolioPage />} />
            <Route path="manual-entry" element={<ManualEntryPage />} />
            <Route path="coming-soon" element={<ComingSoonPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
        <PrivacyConsentBanner />
        <ToastStack />
      </BrowserRouter>
    </FinanceProvider>
  );
}
