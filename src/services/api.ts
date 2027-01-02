import type { Transaction, FinancialGoal } from '../utils/types';

const TOKEN_KEY = 'fs_auth_token';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  monthlyIncome: number;
  totalBalance: number;
  savingsPercent: number;
  currentPlan: 'Basic' | 'Pro' | 'Wealth' | 'Elite';
  expenses: Array<{ name: string; amount: number; color: string }>;
  isOnboarded: boolean;
  isAdmin: boolean;
  statementUploaded: boolean;
  statementUploadsCount: number;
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

export interface PortfolioAsset {
  id?: string;
  symbol: string;
  name: string;
  shares: number;
  avgBuyPrice: number;
  assetType: 'stock' | 'crypto' | 'etf' | 'mutual_fund';
}

export interface AuthFlowResponse {
  requiresOtp?: boolean;
  email?: string;
  purpose?: 'login' | 'signup' | 'google_auth';
  message: string;
  otpPreview?: string;
  expiresAt?: number;
  token?: string;
  rememberMe?: boolean;
  sessionExpiresAt?: number;
  user?: UserProfile;
}

export interface DatabaseStatus {
  connected: boolean;
  mode: string;
  storageFile: string | null;
  error: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface BackgroundAiJob<T = unknown> {
  id: string;
  type: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progressMessage: string;
  createdAt: string;
  updatedAt: string;
  result?: T;
  error?: string;
}

class ApiService {
  private token: string | null = null;
  private inflightGets = new Map<string, Promise<unknown>>();

  constructor() {
    this.token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  }

  setToken(token: string | null, remember: boolean = true) {
    this.token = token;
    if (token) {
      if (remember) {
        sessionStorage.removeItem(TOKEN_KEY);
        localStorage.setItem(TOKEN_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.setItem(TOKEN_KEY, token);
      }
    } else {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
    }
  }

  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    }
    return this.token;
  }

  private resolveApiBase(): string {
    const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^(localhost|127\.0\.0\.1)(:\d+)?/i.test(raw)) return `http://${raw}`;
    return `https://${raw}`;
  }

  private buildConnectionError(apiBase: string, err: unknown): Error {
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (apiBase) {
      return new Error(
        `Cannot reach FinSight API at ${apiBase}. Verify the server is awake (Render Free tier can take ~30s to wake) and CORS allows this origin.`,
        { cause: err }
      );
    }

    if (isLocalHost) {
      return new Error(
        'Cannot connect to FinSight backend server. Please make sure the server is running on http://127.0.0.1:5000 (run "npm run dev").',
        { cause: err }
      );
    }

    return new Error(
      'Backend API URL is not configured for this deployment. Set VITE_API_URL to your Render backend URL in Vercel Environment Variables and redeploy.',
      { cause: err }
    );
  }

  private async request<T>(endpoint: string, options: RequestInit = {}, retries = 2): Promise<T> {
    const method = (options.method || 'GET').toUpperCase();
    const apiBase = this.resolveApiBase();
    const url = apiBase ? `${apiBase}${endpoint}` : endpoint;
    const token = this.getToken();
    const dedupKey = method === 'GET' ? `${url}::${token ? token.slice(-12) : 'anon'}` : null;

    // Coalesce concurrent identical in-flight GET calls (StrictMode, double mounts, overlapping polls)
    if (dedupKey && !options.signal && retries === 2) {
      const existing = this.inflightGets.get(dedupKey);
      if (existing) {
        return existing as Promise<T>;
      }
    }

    const execute = async (): Promise<T> => {
      const headers = new Headers(options.headers || {});
      headers.set('Content-Type', 'application/json');

      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      let response: Response;
      try {
        response = await fetch(url, {
          ...options,
          headers,
          credentials: 'include',
        });
      } catch (err: unknown) {
        // Retry transient startup/cold-start connection failures
        if (retries > 0) {
          await new Promise(res => setTimeout(res, retries === 2 ? 1000 : 1800));
          return this.request<T>(endpoint, options, retries - 1);
        }

        const errName = err instanceof Error ? err.name : '';
        const errMsg = err instanceof Error ? err.message : String(err || '');
        const isNetworkErr = errName === 'TypeError' || errMsg.toLowerCase().includes('fetch');
        if (isNetworkErr) {
          throw this.buildConnectionError(apiBase, err);
        }
        throw err;
      }

      // Retry Vite proxy 503 / Render gateway 502-503 while backend finishes starting
      if ((response.status === 502 || response.status === 503) && retries > 0) {
        await new Promise(res => setTimeout(res, retries === 2 ? 1200 : 2000));
        return this.request<T>(endpoint, options, retries - 1);
      }

      if (response.status === 401) {
        // Clear stored token only on 401 Unauthorized (never on plan/permission 403s)
        if (!endpoint.startsWith('/api/auth/')) {
          this.setToken(null);
        }
      }

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const message = data.error || data.message || `Request failed (${response.status})`;
        throw new Error(message);
      }

      return data as T;
    };

    if (dedupKey && !options.signal && retries === 2) {
      const promise = execute().finally(() => {
        this.inflightGets.delete(dedupKey);
      });
      this.inflightGets.set(dedupKey, promise);
      return promise;
    }

    return execute();
  }

  private persistAuthToken(data: { token?: string; rememberMe?: boolean }, fallbackRemember: boolean) {
    if (data.token) {
      this.setToken(data.token, Boolean(data.rememberMe ?? fallbackRemember));
    }
  }

  // --- Auth ---
  async getAuthConfig() {
    return this.request<{ googleClientId: string | null }>('/api/auth/config', {
      method: 'GET',
    });
  }

  async register(email: string, password: string, name: string, rememberMe = false) {
    const data = await this.request<AuthFlowResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, rememberMe }),
    });
    this.persistAuthToken(data, rememberMe);
    return data;
  }

  async login(email: string, password: string, rememberMe = false) {
    const data = await this.request<AuthFlowResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    this.persistAuthToken(data, rememberMe);
    return data;
  }

  async googleLogin(credential?: string, accessToken?: string, rememberMe = false) {
    const data = await this.request<AuthFlowResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential, accessToken, rememberMe }),
    });
    this.persistAuthToken(data, rememberMe);
    return data;
  }

  async verifyOtp(
    email: string,
    otp: string,
    purpose: 'login' | 'signup' | 'google_auth',
    rememberMe = false
  ) {
    const data = await this.request<{
      message: string;
      token: string;
      rememberMe?: boolean;
      sessionExpiresAt?: number;
      user: UserProfile;
    }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp, purpose, rememberMe }),
    });
    this.persistAuthToken(data, rememberMe);
    return data;
  }

  async resendOtp(email: string, purpose: string) {
    return this.request<{ message: string; otpPreview?: string; expiresAt?: number }>('/api/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    });
  }

  async requestForgotPasswordOtp(email: string) {
    return this.request<{
      success: boolean;
      message: string;
      email: string;
      otpPreview?: string;
      expiresAt?: number;
    }>('/api/auth/forgot-password/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(email: string, otp: string, newPassword: string) {
    return this.request<{ success: boolean; message: string }>('/api/auth/forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify({ email, otp, newPassword }),
    });
  }

  async changePassword(currentPassword: string, newPassword: string) {
    return this.request<{ success: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async getMe() {
    return this.request<{
      user: UserProfile;
      databaseStatus: DatabaseStatus;
      rememberMe?: boolean;
      sessionExpiresAt?: number;
    }>('/api/auth/me', {
      method: 'GET',
    });
  }

  async logout() {
    this.setToken(null);
    try {
      await this.request<{ message: string }>('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
  }

  // --- User Profile ---
  async updateProfile(updates: Partial<UserProfile>) {
    return this.request<{ message: string; user: UserProfile }>('/api/user/profile', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async resetProfile() {
    return this.request<{ message: string; user: UserProfile }>('/api/user/reset', {
      method: 'POST',
    });
  }

  async clearAllData() {
    return this.request<{ message: string; user: UserProfile }>('/api/user/clear-all', {
      method: 'POST',
    });
  }

  // --- Transactions ---
  async getTransactions(params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.page !== undefined) qs.set('page', String(params.page));
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ transactions: Transaction[]; pagination?: PaginationMeta }>(`/api/transactions${query}`, {
      method: 'GET',
    });
  }

  async addTransactions(transactions: Transaction[], closingBalance?: number) {
    return this.request<{ message: string; transactions: Transaction[]; totalBalance?: number }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({ transactions, closingBalance }),
    });
  }

  async updateTransaction(id: string, updates: Partial<Transaction>) {
    return this.request<{ message: string; transaction: Transaction }>(`/api/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async deleteTransaction(id: string) {
    return this.request<{ message: string }>(`/api/transactions/${id}`, {
      method: 'DELETE',
    });
  }

  async clearTransactions() {
    return this.request<{ message: string; deletedCount: number }>('/api/transactions', {
      method: 'DELETE',
    });
  }

  // --- Goals ---
  async getGoals() {
    return this.request<{ goals: FinancialGoal[] }>('/api/goals', {
      method: 'GET',
    });
  }

  async addGoal(goal: Omit<FinancialGoal, 'id' | 'createdAt'>) {
    return this.request<{ message: string; goal: FinancialGoal }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(goal),
    });
  }

  async updateGoal(id: string, updates: Partial<FinancialGoal>) {
    return this.request<{ message: string; goal: FinancialGoal }>(`/api/goals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async deleteGoal(id: string) {
    return this.request<{ message: string }>(`/api/goals/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Portfolio Assets ---
  async getPortfolio() {
    return this.request<{ assets: PortfolioAsset[] }>('/api/portfolio', {
      method: 'GET',
    });
  }

  async savePortfolio(assets: PortfolioAsset[]) {
    return this.request<{ message: string; assets: PortfolioAsset[] }>('/api/portfolio', {
      method: 'POST',
      body: JSON.stringify({ assets }),
    });
  }

  // --- Admin ---
  async getAdminUsers(params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.page !== undefined) qs.set('page', String(params.page));
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ users: UserProfile[]; pagination?: PaginationMeta }>(`/api/admin/users${query}`, {
      method: 'GET',
    });
  }

  async getAdminStats() {
    return this.request<{ stats: Record<string, unknown> }>('/api/admin/stats', {
      method: 'GET',
    });
  }

  async updateAdminUser(email: string, updates: Record<string, unknown>) {
    return this.request<{ message: string; user: UserProfile }>(`/api/admin/users/${encodeURIComponent(email)}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  // --- System Health & Database Explorer ---
  async getHealth() {
    return this.request<{ status: string; timestamp: string; uptime: number; database: DatabaseStatus }>('/api/health', {
      method: 'GET',
    });
  }

  async getDatabaseOverview() {
    return this.request<{ status: DatabaseStatus; collections: Array<{ name: string; count: number }> }>('/api/admin/database/overview', {
      method: 'GET',
    });
  }

  async getDatabaseCollection(name: string, params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.page !== undefined) qs.set('page', String(params.page));
    if (params?.limit !== undefined) qs.set('limit', String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{
      collection: string;
      count: number;
      documents: Array<Record<string, unknown>>;
      pagination?: PaginationMeta;
    }>(`/api/admin/database/collection/${encodeURIComponent(name)}${query}`, {
      method: 'GET',
    });
  }

  // --- AI Statement Parsing & Classification ---
  async getAiStatus() {
    return this.request<AiStatusResponse>('/api/ai/status', {
      method: 'GET',
    });
  }

  async configureGeminiKey(apiKey: string) {
    return this.request<{
      success: boolean;
      message: string;
      activeProvider: 'gemini';
      model: string;
    }>('/api/ai/configure-key', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    });
  }

  async parseStatementWithAi(lines: string[]) {
    return this.request<AiParseResponse>('/api/ai/parse-statement', {
      method: 'POST',
      body: JSON.stringify({ lines }),
    });
  }

  async parseStatementFileWithAi(fileBase64: string, filename: string, password?: string) {
    return this.request<AiParseResponse>('/api/ai/parse-statement', {
      method: 'POST',
      body: JSON.stringify({ fileBase64, filename, password }),
    });
  }

  async reclassifyWithAi() {
    return this.request<{
      message: string;
      provider: string;
      model: string;
      updatedCount?: number;
      transactions: import('../utils/types').Transaction[];
    }>('/api/ai/reclassify', {
      method: 'POST',
    });
  }

  async reclassifyWithAiAsync() {
    return this.request<{
      queued: boolean;
      jobId: string;
      status: BackgroundAiJob['status'];
      progressMessage: string;
    }>('/api/ai/reclassify?async=true', {
      method: 'POST',
      body: JSON.stringify({ async: true }),
    });
  }

  async getAiJobStatus<T = {
    message: string;
    provider: string;
    model: string;
    updatedCount: number;
    transactions: import('../utils/types').Transaction[];
  }>(jobId: string) {
    return this.request<{ job: BackgroundAiJob<T> }>(`/api/ai/jobs/${encodeURIComponent(jobId)}`, {
      method: 'GET',
    });
  }

  async getChatbotHistory() {
    return this.request<{
      messages: Array<{
        id: string;
        role: 'user' | 'assistant';
        text: string;
        timestamp: string;
        provider?: string;
        isOutOfScope?: boolean;
      }>;
      storage?: {
        mode: 'upstash-redis' | 'ioredis' | 'local-fallback';
        connected: boolean;
        detail: string;
        ttlSeconds: number;
        maxMessages: number;
      };
    }>('/api/chatbot/history', {
      method: 'GET',
    });
  }

  async clearChatbotHistory() {
    return this.request<{
      cleared: boolean;
      storage?: {
        mode: 'upstash-redis' | 'ioredis' | 'local-fallback';
        connected: boolean;
        detail: string;
      };
    }>('/api/chatbot/history', {
      method: 'DELETE',
    });
  }

  async sendChatbotMessage(message: string, conversationHistory?: Array<{ role: 'user' | 'assistant'; text: string }>) {
    return this.request<{
      reply: string;
      provider: string;
      isOutOfScope?: boolean;
      timestamp: string;
      storage?: {
        mode: 'upstash-redis' | 'ioredis' | 'local-fallback';
        connected: boolean;
        detail: string;
      };
    }>('/api/chatbot/message', {
      method: 'POST',
      body: JSON.stringify({ message, conversationHistory }),
    });
  }

  // --- Python Data Science & Simulation Suite (Pandas / NumPy) ---
  async getSimulationStatus() {
    return this.request<{
      status: string;
      service: string;
      libraries?: { numpy: string; pandas: string; openpyxl: string };
      capabilities: string[];
    }>('/api/simulations/status', { method: 'GET' });
  }

  async runMonteCarloSimulation(params: MonteCarloParams) {
    return this.request<MonteCarloResponse>('/api/simulations/monte-carlo', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async calculateRetirementProjection(params: RetirementParams) {
    return this.request<RetirementResponse>('/api/simulations/retirement', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async parseStatementWithPandas(content: string, filename: string) {
    return this.request<PandasParseResponse>('/api/simulations/parse-statement', {
      method: 'POST',
      body: JSON.stringify({ content, filename }),
    });
  }

  // --- Razorpay Payment Gateway ---
  async getPaymentConfig() {
    return this.request<{
      isConfigured: boolean;
      keyId: string;
      currency: string;
      plans: {
        pro: { monthly: number; yearly: number };
        wealth: { monthly: number; yearly: number };
      };
    }>('/api/payment/config', { method: 'GET' });
  }

  async createPaymentOrder(planId: string, billingCycle: 'monthly' | 'yearly', userEmail?: string) {
    return this.request<{
      orderId: string;
      amount: number;
      currency: string;
      keyId: string;
      planId: string;
      planName: string;
      billingCycle: string;
      amountInRupees: number;
    }>('/api/payment/create-order', {
      method: 'POST',
      body: JSON.stringify({ planId, billingCycle, userEmail }),
    });
  }

  async verifyPayment(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    planId: string;
    billingCycle: string;
    userEmail?: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      plan: string;
      payment: Record<string, unknown>;
      user: UserProfile;
    }>('/api/payment/verify-payment', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getPaymentHistory() {
    return this.request<{ payments: Array<Record<string, unknown>> }>('/api/payment/history', { method: 'GET' });
  }
}

export interface MonteCarloParams {
  initialInvestment: number;
  monthlyContribution: number;
  timeHorizonYears: number;
  expectedAnnualReturn?: number;
  annualVolatility?: number;
  numSimulations?: number;
  targetGoal?: number;
}

export interface MonteCarloResponse {
  summary: {
    initialInvestment: number;
    monthlyContribution: number;
    timeHorizonYears: number;
    expectedAnnualReturnPct: number;
    annualVolatilityPct: number;
    totalPrincipalInvested: number;
    medianFinalWealth: number;
    expectedGainMedian: number;
    bearMarketP10: number;
    bullMarketP90: number;
    targetGoal?: number;
    probabilityOfSuccessPct: number;
    var95Pct: number;
    cvar95Pct: number;
    simulationRuns: number;
  };
  trajectory: Array<{
    year: number;
    month: number;
    contributed: number;
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  }>;
}

export interface RetirementParams {
  currentAge: number;
  retirementAge: number;
  lifeExpectancy?: number;
  currentSavings: number;
  monthlySavings: number;
  currentMonthlyExpenses: number;
  preRetirementReturn?: number;
  postRetirementReturn?: number;
  inflationRate?: number;
  safeWithdrawalRate?: number;
}

export interface RetirementResponse {
  summary: {
    currentAge: number;
    retirementAge: number;
    lifeExpectancy: number;
    accumulationYears: number;
    decumulationYears: number;
    currentMonthlyExpenses: number;
    futureMonthlyExpenseAtRetirement: number;
    targetCorpusNeeded: number;
    projectedCorpusAtRetirement: number;
    surplusOrShortfall: number;
    fireReadinessScore: number;
    isFullyFunded: boolean;
    capitalDepletionAge: number | string;
    currentMonthlySavings: number;
    recommendedMonthlySavings: number;
    inflationRatePct: number;
    preRetirementReturnPct: number;
    postRetirementReturnPct: number;
  };
  schedule: Array<{
    year: number;
    age: number;
    isRetired: boolean;
    portfolioValue: number;
    annualContribution: number;
    annualWithdrawal: number;
    annualLivingExpense: number;
    annualGrowth: number;
  }>;
}

export interface PandasParseResponse {
  status: string;
  filename: string;
  totalTransactions: number;
  summary: {
    totalIncome: number;
    totalExpenses: number;
    netCashFlow: number;
    savingsRatePct: number;
    averageTransaction: number;
    largestExpense: number;
    categoryBreakdown: Record<string, number>;
  };
  transactions: Array<{
    id: string;
    date: string;
    description: string;
    originalNarration: string;
    amount: number;
    type: 'income' | 'expense';
    category: import('../utils/types').Category;
    balance?: number;
  }>;
}

export interface AiParseResponse {
  provider: 'gemini' | 'heuristic_fallback' | 'pandas' | string;
  model: string;
  summary: {
    totalTransactions: number;
    totalDebits: number;
    totalCredits: number;
    closingBalance?: number;
    period?: string;
    bankDetected?: string;
    categoriesFound: Record<string, number>;
  };
  transactions: Array<{
    id: string;
    date: string;
    rawDescription: string;
    cleanMerchant: string;
    amount: number;
    category: import('../utils/types').Category;
    isRecurring: boolean;
    confidence: number;
    balance?: number;
  }>;
}

export interface AiStatusResponse {
  hasGeminiKey: boolean;
  activeProvider: 'gemini' | 'heuristic_fallback';
  model: string;
  version: string;
  features: string[];
}

export const api = new ApiService();

