import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { Transaction, FinancialGoal } from '../utils/types';
import { api, type UserProfile, type DatabaseStatus } from '../services/api';
import { formatCurrency, getErrorMessage, type FormatOptions } from '../utils/format';
import { pushToast } from '../utils/toast';

interface ExpenseItem {
  name: string;
  amount: number;
  color: string;
}

export interface FinData {
  userName: string;
  userEmail: string;
  monthlyIncome: number;
  totalBalance: number;
  expenses: ExpenseItem[];
  savingsPercent: number;
  isOnboarded: boolean;
  isAdmin: boolean;
  currentPlan: string;
  transactions: Transaction[];
  financialGoals: FinancialGoal[];
  statementUploaded: boolean;
  statementUploadsCount?: number;
  avatarUrl?: string;
  phone?: string;
  occupation?: string;
  city?: string;
  riskTolerance?: 'conservative' | 'moderate' | 'aggressive';
  investmentHorizon?: 'short' | 'medium' | 'long';
  currency?: string;
  stealthMode?: boolean;
  panMasked?: string;
  emergencyMonths?: number;
  financialFocus?: string;
  notifications?: {
    emailDigest?: boolean;
    highExpenseAlert?: boolean;
    budgetWarning?: boolean;
    goalMilestones?: boolean;
    securityAlerts?: boolean;
  };
}

export interface AuthActionResult {
  success: boolean;
  requiresOtp?: boolean;
  email?: string;
  purpose?: 'login' | 'signup' | 'google_auth';
  message?: string;
  otpPreview?: string;
  isAdmin?: boolean;
  error?: string;
}

interface FinCtx {
  data: FinData;
  setData: (d: Partial<FinData>) => Promise<void>;
  reset: () => Promise<void>;
  clearAllData: () => Promise<{ success: boolean; error?: string }>;
  totalExpenses: number;
  savingsAmount: number;
  budget: number;
  allUsers: FinData[];
  isAuthenticated: boolean;
  isLoading: boolean;
  databaseStatus: DatabaseStatus | null;
  checkDatabaseStatus: () => Promise<void>;
  formatMoney: (amount: number, options?: FormatOptions) => string;
  loginAs: (email: string) => void;
  loginWithPassword: (email: string, password: string, rememberMe?: boolean) => Promise<AuthActionResult>;
  loginWithGoogle: (payload: { credential?: string; accessToken?: string } | string, rememberMe?: boolean) => Promise<AuthActionResult>;
  registerUser: (email: string, password: string, name: string, rememberMe?: boolean) => Promise<AuthActionResult>;
  verifyOtpAndLogin: (
    email: string,
    otp: string,
    purpose: 'login' | 'signup' | 'google_auth',
    rememberMe?: boolean
  ) => Promise<{ success: boolean; error?: string; isAdmin?: boolean }>;
  resendOtp: (email: string, purpose: string) => Promise<{ success: boolean; message?: string; otpPreview?: string; error?: string }>;
  requestForgotPasswordOtp: (email: string) => Promise<{ success: boolean; message?: string; otpPreview?: string; error?: string }>;
  resetPasswordWithOtp: (email: string, otp: string, newPassword: string) => Promise<{ success: boolean; message?: string; error?: string }>;
  logoutUser: () => void;
  sessionExpiresAt: number | null;
  sessionRemembered: boolean;
  refreshUserData: () => Promise<void>;
  // Transaction methods
  addTransactions: (txns: Transaction[], closingBalance?: number) => Promise<void>;
  updateTransaction: (id: string, updates: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  clearTransactions: () => Promise<void>;
  // Goal methods
  addGoal: (goal: FinancialGoal) => Promise<void>;
  updateGoal: (id: string, updates: Partial<FinancialGoal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
}

const SESSION_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMEMBER_TIMEOUT_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_EXPIRY_KEY = 'fs_session_expires_at';
const SESSION_REMEMBER_KEY = 'fs_session_remember';

function readStoredSessionExpiry(): number | null {
  const raw = localStorage.getItem(SESSION_EXPIRY_KEY) || sessionStorage.getItem(SESSION_EXPIRY_KEY);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function persistSessionMeta(expiresAt: number, rememberMe: boolean): void {
  localStorage.removeItem('fs_session_start');
  if (rememberMe) {
    sessionStorage.removeItem(SESSION_EXPIRY_KEY);
    localStorage.setItem(SESSION_EXPIRY_KEY, String(expiresAt));
    localStorage.setItem(SESSION_REMEMBER_KEY, 'true');
  } else {
    localStorage.removeItem(SESSION_EXPIRY_KEY);
    localStorage.removeItem(SESSION_REMEMBER_KEY);
    sessionStorage.setItem(SESSION_EXPIRY_KEY, String(expiresAt));
  }
}

function clearStoredSessionMeta(): void {
  localStorage.removeItem('fs_session_start');
  localStorage.removeItem(SESSION_EXPIRY_KEY);
  localStorage.removeItem(SESSION_REMEMBER_KEY);
  sessionStorage.removeItem(SESSION_EXPIRY_KEY);
}

const INIT: FinData = {
  userName: '',
  userEmail: '',
  monthlyIncome: 0,
  totalBalance: 0,
  currentPlan: 'Basic',
  expenses: [
    { name: 'Rent', amount: 0, color: '#a78bfa' },
    { name: 'Food', amount: 0, color: '#f472b6' },
    { name: 'Transport', amount: 0, color: '#60a5fa' },
    { name: 'Utilities', amount: 0, color: '#34d399' },
    { name: 'Entertainment', amount: 0, color: '#fbbf24' },
    { name: 'Other', amount: 0, color: '#94a3b8' },
  ],
  savingsPercent: 20,
  isOnboarded: false,
  isAdmin: false,
  transactions: [],
  financialGoals: [],
  statementUploaded: false,
  statementUploadsCount: 0,
};

const Ctx = createContext<FinCtx | null>(null);
const SessionExpiryCtx = createContext<number | null>(null);

function profileToFinData(profile: UserProfile, txns: Transaction[] = [], goals: FinancialGoal[] = []): FinData {
  return {
    userName: profile.name || '',
    userEmail: profile.email || '',
    monthlyIncome: profile.monthlyIncome || 0,
    totalBalance: profile.totalBalance || 0,
    currentPlan: profile.currentPlan || 'Basic',
    expenses: profile.expenses && profile.expenses.length > 0 ? profile.expenses : INIT.expenses,
    savingsPercent: profile.savingsPercent || 20,
    isOnboarded: !!profile.isOnboarded,
    isAdmin: (profile.email || '').trim().toLowerCase() === (import.meta.env.VITE_ADMIN_EMAIL || 'finsight27@gmail.com').toLowerCase(),
    transactions: txns || [],
    financialGoals: goals || [],
    statementUploaded: !!profile.statementUploaded,
    statementUploadsCount: profile.statementUploadsCount || 0,
    avatarUrl: profile.avatarUrl,
    phone: profile.phone || '',
    occupation: profile.occupation || '',
    city: profile.city || '',
    riskTolerance: profile.riskTolerance || 'moderate',
    investmentHorizon: profile.investmentHorizon || 'medium',
    currency: profile.currency || 'INR',
    stealthMode: !!profile.stealthMode,
    panMasked: profile.panMasked || '',
    emergencyMonths: profile.emergencyMonths ?? 6,
    financialFocus: profile.financialFocus || 'Wealth Accumulation',
    notifications: profile.notifications || {
      emailDigest: true,
      highExpenseAlert: true,
      budgetWarning: true,
      goalMilestones: true,
      securityAlerts: true,
    },
  };
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [data, setFinData] = useState<FinData>(INIT);
  const dataRef = useRef<FinData>(INIT);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [databaseStatus, setDatabaseStatus] = useState<DatabaseStatus | null>(null);
  const [adminUsersList, setAdminUsersList] = useState<FinData[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // --- Session timeout (24h default, or 30 days when Remember Me is enabled) ---
  const [sessionRemembered, setSessionRemembered] = useState<boolean>(() => {
    return localStorage.getItem(SESSION_REMEMBER_KEY) === 'true';
  });
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(() => readStoredSessionExpiry());

  const isAuthenticated = useMemo(() => {
    if (!currentUserEmail) return false;
    if (!sessionExpiresAt) return false;
    if (sessionExpiresAt <= Date.now()) return false;
    return true;
  }, [currentUserEmail, sessionExpiresAt]);

  const logoutUser = useCallback(() => {
    api.setToken(null);
    api.logout().catch(() => {});
    setCurrentUserEmail(null);
    setSessionExpiresAt(null);
    setSessionRemembered(false);
    clearStoredSessionMeta();
    setFinData(INIT);
    setAdminUsersList([]);
  }, []);

  // Safe chunked expiration timer (prevents 32-bit setTimeout overflow on 30-day sessions)
  useEffect(() => {
    if (!sessionExpiresAt || !currentUserEmail) return;
    let timerId: number | undefined;
    const MAX_SAFE_TIMER_MS = 24 * 60 * 60 * 1000;

    const scheduleCheck = () => {
      const remaining = sessionExpiresAt - Date.now();
      if (remaining <= 0) {
        logoutUser();
        return;
      }
      timerId = window.setTimeout(scheduleCheck, Math.min(remaining, MAX_SAFE_TIMER_MS));
    };

    scheduleCheck();
    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [sessionExpiresAt, currentUserEmail, logoutUser]);

  // Load user data from backend API
  const refreshUserData = useCallback(async () => {
    const token = api.getToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    try {
      const [meRes, txnsRes, goalsRes] = await Promise.all([
        api.getMe(),
        api.getTransactions().catch(() => ({ transactions: [] })),
        api.getGoals().catch(() => ({ goals: [] })),
      ]);

      setDatabaseStatus(meRes.databaseStatus);
      const finData = profileToFinData(meRes.user, txnsRes.transactions, goalsRes.goals);
      setFinData(finData);
      setCurrentUserEmail(finData.userEmail);

      const remembered = Boolean(meRes.rememberMe ?? (localStorage.getItem(SESSION_REMEMBER_KEY) === 'true'));
      const effectiveExp =
        meRes.sessionExpiresAt ||
        readStoredSessionExpiry() ||
        Date.now() + (remembered ? REMEMBER_TIMEOUT_MS : SESSION_TIMEOUT_MS);
      persistSessionMeta(effectiveExp, remembered);
      setSessionRemembered(remembered);
      setSessionExpiresAt(effectiveExp);

      // If user is admin, also load all platform users
      if (finData.isAdmin) {
        try {
          const adminRes = await api.getAdminUsers();
          setAdminUsersList(adminRes.users.map(u => profileToFinData(u)));
        } catch (e) {
          console.warn('[FinanceContext] Could not fetch admin users:', e);
        }
      }
    } catch (err) {
      console.warn('[FinanceContext] Auth check failed:', err);
      api.setToken(null);
      clearStoredSessionMeta();
      setCurrentUserEmail(null);
      setSessionExpiresAt(null);
      setSessionRemembered(false);
      setFinData(INIT);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial load on mount
  useEffect(() => {
    refreshUserData();
  }, [refreshUserData]);

  const checkDatabaseStatus = useCallback(async () => {
    try {
      const res = await api.getHealth();
      setDatabaseStatus(prev => {
        const next = res.database;
        if (
          prev &&
          prev.connected === next.connected &&
          prev.mode === next.mode &&
          prev.storageFile === next.storageFile &&
          prev.error === next.error
        ) {
          return prev;
        }
        return next;
      });
    } catch {
      setDatabaseStatus(prev => (prev === null ? prev : null));
    }
  }, []);

  // Periodic health & db check
  useEffect(() => {
    checkDatabaseStatus();
    const interval = setInterval(checkDatabaseStatus, 10000);
    return () => clearInterval(interval);
  }, [checkDatabaseStatus]);

  const establishSession = useCallback(
    async (user: UserProfile, rememberMe = false, serverExpiresAt?: number) => {
      const [txnsRes, goalsRes] = await Promise.all([
        api.getTransactions().catch(() => ({ transactions: [] })),
        api.getGoals().catch(() => ({ goals: [] })),
      ]);

      const finData = profileToFinData(user, txnsRes.transactions, goalsRes.goals);
      setFinData(finData);
      setCurrentUserEmail(finData.userEmail);

      const durationMs = rememberMe ? REMEMBER_TIMEOUT_MS : SESSION_TIMEOUT_MS;
      const effectiveExp = serverExpiresAt || Date.now() + durationMs;
      persistSessionMeta(effectiveExp, rememberMe);
      setSessionRemembered(rememberMe);
      setSessionExpiresAt(effectiveExp);

      if (finData.isAdmin) {
        api.getAdminUsers()
          .then(adminRes => setAdminUsersList(adminRes.users.map(u => profileToFinData(u))))
          .catch(() => {});
      }

      return finData;
    },
    []
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string, rememberMe = false): Promise<AuthActionResult> => {
      try {
        const cleanEmail = email.trim().toLowerCase();
        // Clear any prior credentials and tokens first
        api.setToken(null);
        setCurrentUserEmail(null);
        setSessionExpiresAt(null);
        setSessionRemembered(false);
        clearStoredSessionMeta();

        const res = await api.login(cleanEmail, password, rememberMe);

        if (res.requiresOtp) {
          return {
            success: true,
            requiresOtp: true,
            email: res.email || cleanEmail,
            purpose: res.purpose || 'login',
            message: res.message,
            otpPreview: res.otpPreview,
          };
        }

        if (res.user) {
          const effectiveRemember = Boolean(res.rememberMe ?? rememberMe);
          const finData = await establishSession(res.user, effectiveRemember, res.sessionExpiresAt);
          return { success: true, isAdmin: finData.isAdmin };
        }

        return { success: true };
      } catch (error: unknown) {
        api.setToken(null);
        setCurrentUserEmail(null);
        setSessionExpiresAt(null);
        setSessionRemembered(false);
        clearStoredSessionMeta();
        return { success: false, error: getErrorMessage(error, 'Login failed.') };
      }
    },
    [establishSession]
  );

  const loginWithGoogle = useCallback(
    async (
      payload: { credential?: string; accessToken?: string } | string,
      rememberMe = false
    ): Promise<AuthActionResult> => {
      try {
        const cred = typeof payload === 'string' ? payload : payload.credential;
        const access = typeof payload === 'object' ? payload.accessToken : undefined;
        const res = await api.googleLogin(cred, access, rememberMe);

        if (res.requiresOtp) {
          return {
            success: true,
            requiresOtp: true,
            email: res.email,
            purpose: res.purpose || 'google_auth',
            message: res.message,
            otpPreview: res.otpPreview,
          };
        }

        if (res.user) {
          const effectiveRemember = Boolean(res.rememberMe ?? rememberMe);
          const finData = await establishSession(res.user, effectiveRemember, res.sessionExpiresAt);
          return { success: true, isAdmin: finData.isAdmin };
        }

        return { success: true };
      } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'Google sign-in failed.') };
      }
    },
    [establishSession]
  );

  const registerUser = useCallback(
    async (email: string, password: string, name: string, rememberMe = false): Promise<AuthActionResult> => {
      try {
        const cleanEmail = email.trim().toLowerCase();
        const res = await api.register(cleanEmail, password, name, rememberMe);

        if (res.requiresOtp) {
          return {
            success: true,
            requiresOtp: true,
            email: res.email || cleanEmail,
            purpose: res.purpose || 'signup',
            message: res.message,
            otpPreview: res.otpPreview,
          };
        }

        if (res.user) {
          const effectiveRemember = Boolean(res.rememberMe ?? rememberMe);
          const finData = await establishSession(res.user, effectiveRemember, res.sessionExpiresAt);
          return { success: true, isAdmin: finData.isAdmin };
        }

        return { success: true };
      } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'Registration failed.') };
      }
    },
    [establishSession]
  );

  const verifyOtpAndLogin = useCallback(
    async (
      email: string,
      otp: string,
      purpose: 'login' | 'signup' | 'google_auth',
      rememberMe = false
    ): Promise<{ success: boolean; error?: string; isAdmin?: boolean }> => {
      try {
        const cleanEmail = email.trim().toLowerCase();
        const res = await api.verifyOtp(cleanEmail, otp, purpose, rememberMe);

        const effectiveRemember = Boolean(res.rememberMe ?? rememberMe);
        const finData = await establishSession(res.user, effectiveRemember, res.sessionExpiresAt);
        return { success: true, isAdmin: finData.isAdmin };
      } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'Verification failed.') };
      }
    },
    [establishSession]
  );

  const resendOtp = useCallback(async (email: string, purpose: string) => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await api.resendOtp(cleanEmail, purpose);
      return { success: true, message: res.message, otpPreview: res.otpPreview };
    } catch (error: unknown) {
      return { success: false, error: getErrorMessage(error, 'Failed to resend code.') };
    }
  }, []);

  const requestForgotPasswordOtp = useCallback(async (email: string) => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await api.requestForgotPasswordOtp(cleanEmail);
      return { success: true, message: res.message, otpPreview: res.otpPreview };
    } catch (error: unknown) {
      return { success: false, error: getErrorMessage(error, 'Failed to send reset code.') };
    }
  }, []);

  const resetPasswordWithOtp = useCallback(async (email: string, otp: string, newPassword: string) => {
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await api.resetPassword(cleanEmail, otp, newPassword);
      return { success: true, message: res.message };
    } catch (error: unknown) {
      return { success: false, error: getErrorMessage(error, 'Failed to reset password.') };
    }
  }, []);


  const loginAs = useCallback((email: string) => {
    setCurrentUserEmail(email);
    setFinData(prev => ({ ...prev, userEmail: email }));
    const expiresAt = Date.now() + SESSION_TIMEOUT_MS;
    persistSessionMeta(expiresAt, false);
    setSessionRemembered(false);
    setSessionExpiresAt(expiresAt);
  }, []);

  const setData = useCallback(async (d: Partial<FinData>) => {
    const rollbackPatch: Partial<FinData> = {};
    for (const key of Object.keys(d) as Array<keyof FinData>) {
      (rollbackPatch as Record<string, unknown>)[key] = dataRef.current[key];
    }

    // Optimistic UI update
    setFinData(prev => ({ ...prev, ...d }));

    try {
      const payload: Partial<UserProfile> = {};
      if (d.userName !== undefined) payload.name = d.userName;
      if (d.monthlyIncome !== undefined) payload.monthlyIncome = d.monthlyIncome;
      if (d.totalBalance !== undefined) payload.totalBalance = d.totalBalance;
      if (d.savingsPercent !== undefined) payload.savingsPercent = d.savingsPercent;
      if (d.currentPlan !== undefined) payload.currentPlan = d.currentPlan as UserProfile['currentPlan'];
      if (d.isOnboarded !== undefined) payload.isOnboarded = d.isOnboarded;
      if (d.expenses !== undefined) payload.expenses = d.expenses;
      if (d.statementUploaded !== undefined) payload.statementUploaded = d.statementUploaded;
      if (d.statementUploadsCount !== undefined) payload.statementUploadsCount = d.statementUploadsCount;
      if (d.avatarUrl !== undefined) payload.avatarUrl = d.avatarUrl;
      if (d.phone !== undefined) payload.phone = d.phone;
      if (d.occupation !== undefined) payload.occupation = d.occupation;
      if (d.city !== undefined) payload.city = d.city;
      if (d.riskTolerance !== undefined) payload.riskTolerance = d.riskTolerance;
      if (d.investmentHorizon !== undefined) payload.investmentHorizon = d.investmentHorizon;
      if (d.currency !== undefined) payload.currency = d.currency;
      if (d.stealthMode !== undefined) payload.stealthMode = d.stealthMode;
      if (d.panMasked !== undefined) payload.panMasked = d.panMasked;
      if (d.emergencyMonths !== undefined) payload.emergencyMonths = d.emergencyMonths;
      if (d.financialFocus !== undefined) payload.financialFocus = d.financialFocus;
      if (d.notifications !== undefined) payload.notifications = d.notifications;

      await api.updateProfile(payload);
    } catch (err) {
      console.error('[FinanceContext] Failed to persist profile changes to backend:', err);
      setFinData(prev => ({ ...prev, ...rollbackPatch }));
      pushToast('Sync Warning', getErrorMessage(err, 'Could not save profile changes. Reverted to previous state.'), 'warning');
    }
  }, []);

  const reset = useCallback(async () => {
    try {
      await api.resetProfile();
      await refreshUserData();
    } catch (err) {
      console.error('[FinanceContext] Failed to reset profile:', err);
    }
  }, [refreshUserData]);

  const clearAllData = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    try {
      await api.clearAllData();
      setFinData(prev => ({
        ...INIT,
        userName: prev.userName,
        userEmail: prev.userEmail,
        isAdmin: prev.isAdmin,
        currentPlan: prev.currentPlan,
      }));
      await refreshUserData();
      return { success: true };
    } catch (err: unknown) {
      console.error('[FinanceContext] Failed to clear all data:', err);
      return { success: false, error: getErrorMessage(err, 'Failed to clear all data.') };
    }
  }, [refreshUserData]);

  // Transaction CRUD
  const addTransactions = useCallback(async (txns: Transaction[], closingBalance?: number) => {
    const prevSnapshot = {
      totalBalance: dataRef.current.totalBalance,
      transactions: dataRef.current.transactions || [],
      statementUploaded: dataRef.current.statementUploaded,
      statementUploadsCount: dataRef.current.statementUploadsCount || 0,
    };

    // Optimistic update
    setFinData(prev => {
      const existing = prev.transactions || [];
      const sigs = new Set(existing.map(t => `${t.date}_${t.amount}_${t.description.slice(0, 20)}`));
      const toAdd = txns.filter(t => !sigs.has(`${t.date}_${t.amount}_${t.description.slice(0, 20)}`));
      return {
        ...prev,
        totalBalance: (closingBalance !== undefined && !isNaN(closingBalance)) ? closingBalance : prev.totalBalance,
        transactions: [...existing, ...toAdd],
        statementUploaded: true,
        statementUploadsCount: (prev.statementUploadsCount || 0) + 1,
      };
    });

    try {
      await api.addTransactions(txns, closingBalance);
      // Reload fresh transactions & user data (including updated totalBalance) from server
      await refreshUserData();
    } catch (err) {
      console.error('[FinanceContext] Failed to save transactions to database:', err);
      setFinData(prev => ({ ...prev, ...prevSnapshot }));
      pushToast('Save Failed', getErrorMessage(err, 'Could not persist transactions. Reverted local changes.'), 'warning');
    }
  }, [refreshUserData]);

  const updateTransaction = useCallback(async (id: string, updates: Partial<Transaction>) => {
    const prevTransaction = (dataRef.current.transactions || []).find(t => t.id === id);

    setFinData(prev => ({
      ...prev,
      transactions: (prev.transactions || []).map(t => (t.id === id ? { ...t, ...updates } : t)),
    }));

    try {
      await api.updateTransaction(id, updates);
    } catch (err) {
      console.error('[FinanceContext] Failed to update transaction on backend:', err);
      if (prevTransaction) {
        setFinData(prev => ({
          ...prev,
          transactions: (prev.transactions || []).map(t => (t.id === id ? prevTransaction : t)),
        }));
      }
      pushToast('Update Failed', getErrorMessage(err, 'Could not save transaction change. Reverted.'), 'warning');
    }
  }, []);

  const deleteTransaction = useCallback(async (id: string) => {
    const prevTransactions = dataRef.current.transactions || [];

    setFinData(prev => ({
      ...prev,
      transactions: (prev.transactions || []).filter(t => t.id !== id),
    }));

    try {
      await api.deleteTransaction(id);
    } catch (err) {
      console.error('[FinanceContext] Failed to delete transaction on backend:', err);
      setFinData(prev => ({ ...prev, transactions: prevTransactions }));
      pushToast('Delete Failed', getErrorMessage(err, 'Could not delete transaction. Restored item.'), 'warning');
    }
  }, []);

  const clearTransactions = useCallback(async () => {
    const prevTransactions = dataRef.current.transactions || [];

    setFinData(prev => ({
      ...prev,
      transactions: [],
    }));

    try {
      await api.clearTransactions();
      const res = await api.getTransactions();
      setFinData(prev => ({ ...prev, transactions: res.transactions || [] }));
    } catch (err) {
      console.error('[FinanceContext] Failed to clear transactions on backend:', err);
      setFinData(prev => ({ ...prev, transactions: prevTransactions }));
      pushToast('Clear Failed', getErrorMessage(err, 'Could not clear transactions. Restored records.'), 'warning');
    }
  }, []);

  // Goal CRUD
  const addGoal = useCallback(async (goal: FinancialGoal) => {
    const prevGoals = dataRef.current.financialGoals || [];

    setFinData(prev => ({
      ...prev,
      financialGoals: [...(prev.financialGoals || []), goal],
    }));

    try {
      const res = await api.addGoal(goal);
      if (res.goal) {
        setFinData(prev => ({
          ...prev,
          financialGoals: [...(prev.financialGoals || []).filter(g => g.id !== goal.id), res.goal],
        }));
      }
    } catch (err) {
      console.error('[FinanceContext] Failed to add goal to database:', err);
      setFinData(prev => ({ ...prev, financialGoals: prevGoals }));
      pushToast('Goal Save Failed', getErrorMessage(err, 'Could not save new goal. Reverted.'), 'warning');
    }
  }, []);

  const updateGoal = useCallback(async (id: string, updates: Partial<FinancialGoal>) => {
    const prevGoal = (dataRef.current.financialGoals || []).find(g => g.id === id);

    setFinData(prev => ({
      ...prev,
      financialGoals: (prev.financialGoals || []).map(g => (g.id === id ? { ...g, ...updates } : g)),
    }));

    try {
      await api.updateGoal(id, updates);
    } catch (err) {
      console.error('[FinanceContext] Failed to update goal on backend:', err);
      if (prevGoal) {
        setFinData(prev => ({
          ...prev,
          financialGoals: (prev.financialGoals || []).map(g => (g.id === id ? prevGoal : g)),
        }));
      }
      pushToast('Goal Update Failed', getErrorMessage(err, 'Could not update goal. Reverted.'), 'warning');
    }
  }, []);

  const deleteGoal = useCallback(async (id: string) => {
    const prevGoals = dataRef.current.financialGoals || [];

    setFinData(prev => ({
      ...prev,
      financialGoals: (prev.financialGoals || []).filter(g => g.id !== id),
    }));

    try {
      await api.deleteGoal(id);
    } catch (err) {
      console.error('[FinanceContext] Failed to delete goal on backend:', err);
      setFinData(prev => ({ ...prev, financialGoals: prevGoals }));
      pushToast('Goal Delete Failed', getErrorMessage(err, 'Could not delete goal. Restored.'), 'warning');
    }
  }, []);

  const totalExpenses = data.expenses.reduce((s, e) => s + e.amount, 0);
  const savingsAmount = Math.round((data.monthlyIncome * data.savingsPercent) / 100);
  const budget = data.monthlyIncome - totalExpenses - savingsAmount;

  const allUsers = useMemo(() => {
    if (adminUsersList.length > 0) return adminUsersList;
    return currentUserEmail ? [data] : [];
  }, [adminUsersList, currentUserEmail, data]);

  const formatMoney = useCallback((amount: number, options?: FormatOptions) => {
    return formatCurrency(amount, !!data.stealthMode, options);
  }, [data.stealthMode]);

  const contextValue = useMemo<FinCtx>(
    () => ({
      data,
      setData,
      reset,
      clearAllData,
      totalExpenses,
      savingsAmount,
      budget,
      allUsers,
      isAuthenticated,
      isLoading,
      databaseStatus,
      checkDatabaseStatus,
      formatMoney,
      loginAs,
      loginWithPassword,
      loginWithGoogle,
      registerUser,
      verifyOtpAndLogin,
      resendOtp,
      requestForgotPasswordOtp,
      resetPasswordWithOtp,
      logoutUser,
      sessionExpiresAt,
      sessionRemembered,
      refreshUserData,
      addTransactions,
      updateTransaction,
      deleteTransaction,
      clearTransactions,
      addGoal,
      updateGoal,
      deleteGoal,
    }),
    [
      data,
      setData,
      reset,
      clearAllData,
      totalExpenses,
      savingsAmount,
      budget,
      allUsers,
      isAuthenticated,
      isLoading,
      databaseStatus,
      checkDatabaseStatus,
      formatMoney,
      loginAs,
      loginWithPassword,
      loginWithGoogle,
      registerUser,
      verifyOtpAndLogin,
      resendOtp,
      requestForgotPasswordOtp,
      resetPasswordWithOtp,
      logoutUser,
      sessionExpiresAt,
      sessionRemembered,
      refreshUserData,
      addTransactions,
      updateTransaction,
      deleteTransaction,
      clearTransactions,
      addGoal,
      updateGoal,
      deleteGoal,
    ]
  );

  return (
    <Ctx.Provider value={contextValue}>
      <SessionExpiryCtx.Provider value={sessionExpiresAt}>
        {children}
      </SessionExpiryCtx.Provider>
    </Ctx.Provider>
  );
}

/**
 * Isolated 1-second countdown hook so only session-timer badges tick every second
 * without forcing dashboard charts or workspace pages to re-render.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useSessionTimeLeft(): number {
  const expiresAt = useContext(SessionExpiryCtx);
  const [timeLeft, setTimeLeft] = useState<number>(() =>
    expiresAt ? Math.max(0, expiresAt - Date.now()) : SESSION_TIMEOUT_MS
  );

  useEffect(() => {
    if (!expiresAt) return;
    const sync = () => setTimeLeft(Math.max(0, expiresAt - Date.now()));
    sync();
    const interval = window.setInterval(sync, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt]);

  return expiresAt ? timeLeft : 0;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFinance() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFinance requires FinanceProvider');
  return c;
}
