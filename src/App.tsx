import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import OnboardingPage from './pages/OnboardingPage';
import DashboardLayout from './components/DashboardLayout';
import DashboardPage from './pages/DashboardPage';
import InsightsPage from './pages/InsightsPage';
import ReportsPage from './pages/ReportsPage';
import PremiumPage from './pages/PremiumPage';
import SupportPage from './pages/SupportPage';
import ProfilePage from './pages/ProfilePage';
import AdminLayout from './components/AdminLayout';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminRevenuePage from './pages/AdminRevenuePage';
import AdminSettingsPage from './pages/AdminSettingsPage';
import AdminDatabasePage from './pages/AdminDatabasePage';
import ComingSoonPage from './pages/ComingSoonPage';
import TransactionsPage from './pages/TransactionsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import GoalsPage from './pages/GoalsPage';
import ExportPage from './pages/ExportPage';
import PortfolioPage from './pages/PortfolioPage';
import ManualEntryPage from './pages/ManualEntryPage';
import LegalPage from './pages/LegalPage';
import NotFoundPage from './pages/NotFoundPage';
import PrivacyConsentBanner from './components/PrivacyConsentBanner';
import DocumentMeta from './components/DocumentMeta';
import ToastStack from './components/motion/ToastStack';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useFinance();
  if (isLoading) {
    return (
      <div style={{ display: 'flex', height: '100svh', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', color: 'var(--pop)', fontWeight: 600, fontSize: 16 }}>
        Loading FinSight...
      </div>
    );
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, data, isLoading } = useFinance();
  if (isLoading) {
    return (
      <div style={{ display: 'flex', height: '100svh', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', color: 'var(--pop)', fontWeight: 600, fontSize: 16 }}>
        Loading FinSight...
      </div>
    );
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
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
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
        <PrivacyConsentBanner />
        <ToastStack />
      </BrowserRouter>
    </FinanceProvider>
  );
}
