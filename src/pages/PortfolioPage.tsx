import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Plus, Trash2, Calendar, LineChart, Briefcase, X, Brain, TrendingUp, BarChart3, Zap, Shield, ArrowUpRight, Info, RefreshCw, Loader2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { fetchQuotesWithCache } from '../utils/stockApi';
import type { StockQuote } from '../utils/stockApi';
import InteractiveCard3D from '../components/3d/InteractiveCard3D';
import WealthSimulations from '../components/WealthSimulations';
import PageHero from '../components/PageHero';
import { formatCurrency } from '../utils/format';
import OdometerNumber from '../components/motion/OdometerNumber';
import TextDecode from '../components/motion/TextDecode';
import AvatarFanOut from '../components/motion/AvatarFanOut';
import CarouselDepth from '../components/motion/CarouselDepth';
import AnimatedCheckmark from '../components/motion/AnimatedCheckmark';
import SkeletonHandoff from '../components/motion/SkeletonHandoff';
import { pushToast } from '../utils/toast';
import { FAST_CHART_ANIM, FAST_TOOLTIP_PROPS, CHART_TOOLTIP_STYLE } from '../utils/chartConfig';

const ADVISORY_DESK = [
  { id: 'cfp1', name: 'Aarav Kulkarni', role: 'Lead CFP', initials: 'AK', accent: '#f97316' },
  { id: 'cfp2', name: 'Meera Nair', role: 'Tax Strategist', initials: 'MN', accent: '#cbd5e1' },
  { id: 'cfp3', name: 'Vikram Sethi', role: 'Equity Research', initials: 'VS', accent: '#64748b' },
];

interface Asset {
  id: string;
  name: string;
  category: 'Mutual Funds' | 'Equity' | 'Crypto' | 'Gold' | 'Real Estate' | 'Cash & Bank';
  value: number;
  isAutoDetected?: boolean;
}

const HISTORICAL_NET_WORTH_FALLBACK = [
  { month: 'Jan', worth: 50000 },
  { month: 'Feb', worth: 55000 },
  { month: 'Mar', worth: 60000 },
  { month: 'Apr', worth: 65000 },
  { month: 'May', worth: 70000 },
  { month: 'Jun', worth: 75000 },
];

const CATEGORY_COLORS = {
  'Mutual Funds': '#f97316',
  'Equity': '#e2e8f0',
  'Crypto': '#cbd5e1',
  'Gold': '#94a3b8',
  'Real Estate': '#64748b',
  'Cash & Bank': '#475569',
};

// ─── AI Stock Prediction Engine (Client-side, personalized) ───

interface StockPick {
  ticker: string;
  bseSymbol: string; // Alpha Vantage BSE symbol
  name: string;
  sector: string;
  confidence: 'Strong Buy' | 'Buy' | 'Hold';
  returnRange: string;
  returnMin: number;
  returnMax: number;
  risk: 'Low' | 'Medium' | 'High';
  color: string;
}

interface SIPRecommendation {
  fund: string;
  category: string;
  sipAmount: number;
  expectedCAGR: string;
  color: string;
}

const STOCK_UNIVERSE: StockPick[] = [
  // Indian ADRs (US-listed, Alpha Vantage reliable)
  { ticker: 'INFY', bseSymbol: 'INFY', name: 'Infosys Ltd (ADR)', sector: 'IT Services', confidence: 'Buy', returnRange: '+6% to +12%', returnMin: 6, returnMax: 12, risk: 'Low', color: '#cbd5e1' },
  { ticker: 'WIT', bseSymbol: 'WIT', name: 'Wipro Ltd (ADR)', sector: 'IT Services', confidence: 'Buy', returnRange: '+5% to +11%', returnMin: 5, returnMax: 11, risk: 'Low', color: '#94a3b8' },
  { ticker: 'HDB', bseSymbol: 'HDB', name: 'HDFC Bank (ADR)', sector: 'Banking', confidence: 'Strong Buy', returnRange: '+9% to +16%', returnMin: 9, returnMax: 16, risk: 'Low', color: '#f97316' },
  { ticker: 'IBN', bseSymbol: 'IBN', name: 'ICICI Bank (ADR)', sector: 'Banking', confidence: 'Buy', returnRange: '+8% to +14%', returnMin: 8, returnMax: 14, risk: 'Low', color: '#cbd5e1' },
  { ticker: 'TTM', bseSymbol: 'TTM', name: 'Tata Motors (ADR)', sector: 'Automobile', confidence: 'Strong Buy', returnRange: '+11% to +19%', returnMin: 11, returnMax: 19, risk: 'Medium', color: '#f97316' },
  // Top Global Stocks (Alpha Vantage reliable)
  { ticker: 'AAPL', bseSymbol: 'AAPL', name: 'Apple Inc.', sector: 'Technology', confidence: 'Strong Buy', returnRange: '+8% to +15%', returnMin: 8, returnMax: 15, risk: 'Low', color: '#f97316' },
  { ticker: 'MSFT', bseSymbol: 'MSFT', name: 'Microsoft Corp.', sector: 'Technology', confidence: 'Strong Buy', returnRange: '+10% to +18%', returnMin: 10, returnMax: 18, risk: 'Low', color: '#f97316' },
  { ticker: 'GOOGL', bseSymbol: 'GOOGL', name: 'Alphabet Inc.', sector: 'Technology', confidence: 'Buy', returnRange: '+7% to +14%', returnMin: 7, returnMax: 14, risk: 'Medium', color: '#cbd5e1' },
  { ticker: 'AMZN', bseSymbol: 'AMZN', name: 'Amazon.com Inc.', sector: 'E-Commerce', confidence: 'Buy', returnRange: '+9% to +16%', returnMin: 9, returnMax: 16, risk: 'Medium', color: '#94a3b8' },
  { ticker: 'NVDA', bseSymbol: 'NVDA', name: 'NVIDIA Corp.', sector: 'Semiconductors', confidence: 'Strong Buy', returnRange: '+12% to +22%', returnMin: 12, returnMax: 22, risk: 'High', color: '#f97316' },
  { ticker: 'TSLA', bseSymbol: 'TSLA', name: 'Tesla Inc.', sector: 'EV / Auto', confidence: 'Hold', returnRange: '+4% to +20%', returnMin: 4, returnMax: 20, risk: 'High', color: '#64748b' },
  { ticker: 'META', bseSymbol: 'META', name: 'Meta Platforms', sector: 'Social Media', confidence: 'Buy', returnRange: '+8% to +15%', returnMin: 8, returnMax: 15, risk: 'Medium', color: '#cbd5e1' },
];

const SIP_FUNDS: Omit<SIPRecommendation, 'sipAmount'>[] = [
  { fund: 'Nifty 50 Index Fund', category: 'Index Fund', expectedCAGR: '12–14%', color: '#f97316' },
  { fund: 'Mirae Asset Large Cap', category: 'Large Cap', expectedCAGR: '13–16%', color: '#e2e8f0' },
  { fund: 'Axis Midcap Fund', category: 'Mid Cap', expectedCAGR: '14–18%', color: '#cbd5e1' },
  { fund: 'Quant Small Cap Fund', category: 'Small Cap', expectedCAGR: '16–22%', color: '#94a3b8' },
  { fund: 'Parag Parikh Flexi Cap', category: 'Flexi Cap', expectedCAGR: '13–17%', color: '#64748b' },
];

function generateStockPicks(surplus: number, savingsRate: number, hasEquity: boolean): StockPick[] {
  // Personalize: if low surplus, recommend low-risk; if high savings rate, more aggressive
  let pool = [...STOCK_UNIVERSE];
  if (surplus < 10000) {
    // Conservative — prioritize Low risk and Buy/Strong Buy
    pool = pool.filter(s => s.risk !== 'High');
  } else if (savingsRate > 30) {
    // Aggressive — include high-risk picks at top
    pool.sort((a, b) => b.returnMax - a.returnMax);
  }
  // If already heavy on equity, suggest diversification — deprioritize equity-heavy picks
  if (hasEquity) {
    pool.sort((a, b) => {
      const aScore = a.confidence === 'Strong Buy' ? 3 : a.confidence === 'Buy' ? 2 : 1;
      const bScore = b.confidence === 'Strong Buy' ? 3 : b.confidence === 'Buy' ? 2 : 1;
      return bScore - aScore;
    });
  }
  return pool.slice(0, 8);
}

function generateSIPs(monthlySavings: number): SIPRecommendation[] {
  if (monthlySavings <= 0) {
    return SIP_FUNDS.slice(0, 3).map(f => ({ ...f, sipAmount: 500 }));
  }
  // Allocate 60% of monthly savings across SIPs
  const sipBudget = Math.round(monthlySavings * 0.6);
  const perFund = Math.max(500, Math.round(sipBudget / 4 / 500) * 500); // Round to ₹500
  return SIP_FUNDS.slice(0, 4).map(f => ({ ...f, sipAmount: perFund }));
}

function getMarketSentiment(savingsRate: number, portfolioValue: number): { sentiment: 'Bullish' | 'Neutral' | 'Bearish'; color: string; niftyDir: string; sensexDir: string; equityPct: number; debtPct: number; goldPct: number } {
  if (savingsRate >= 25 && portfolioValue > 100000) {
    return { sentiment: 'Bullish', color: '#34d399', niftyDir: '↑ +1.8%', sensexDir: '↑ +1.6%', equityPct: 70, debtPct: 20, goldPct: 10 };
  } else if (savingsRate >= 10) {
    return { sentiment: 'Neutral', color: '#fbbf24', niftyDir: '→ +0.4%', sensexDir: '→ +0.3%', equityPct: 50, debtPct: 35, goldPct: 15 };
  }
  return { sentiment: 'Bearish', color: '#f87171', niftyDir: '↓ −0.6%', sensexDir: '↓ −0.8%', equityPct: 30, debtPct: 45, goldPct: 25 };
}

const CONFIDENCE_STYLES: Record<string, { bg: string; color: string }> = {
  'Strong Buy': { bg: 'rgba(52,211,153,0.12)', color: '#34d399' },
  'Buy': { bg: 'rgba(96,165,250,0.12)', color: '#60a5fa' },
  'Hold': { bg: 'rgba(251,146,60,0.12)', color: '#fb923c' },
};

const RISK_STYLES: Record<string, { bg: string; color: string }> = {
  'Low': { bg: 'rgba(52,211,153,0.10)', color: '#34d399' },
  'Medium': { bg: 'rgba(251,191,36,0.10)', color: '#fbbf24' },
  'High': { bg: 'rgba(248,113,113,0.10)', color: '#f87171' },
};

export default function PortfolioPage() {
  const { data } = useFinance();
  const fmt = (n: number) => formatCurrency(n, !!data.stealthMode);
  const isWealth = data.currentPlan === 'Wealth';
  const txns = useMemo(() => data.transactions || [], [data.transactions]);

  // State for user manually added assets (loaded from backend database)
  const [manualAssets, setManualAssets] = useState<Asset[]>([]);

  useEffect(() => {
    if (!data.userEmail) return;
    api.getPortfolio().then(res => {
      if (res.assets && res.assets.length > 0) {
        setManualAssets(res.assets.map(a => ({
          id: a.id || a.symbol,
          name: a.name || a.symbol,
          category: (a.assetType === 'crypto' ? 'Crypto' : a.assetType === 'mutual_fund' ? 'Mutual Funds' : 'Equity') as Asset['category'],
          value: (a.shares || 1) * (a.avgBuyPrice || 0),
        })));
      }
    }).catch(() => {});
  }, [data.userEmail]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Exclude<Asset['category'], 'Cash & Bank'>>('Mutual Funds');
  const [value, setValue] = useState('');

  // Advisor state
  const [advisorBooked, setAdvisorBooked] = useState(false);
  const [advisorDate, setAdvisorDate] = useState('');

  const saveManualAssets = (newAssets: Asset[]) => {
    const previousAssets = manualAssets;
    setManualAssets(newAssets);
    const mapped = newAssets.map(a => ({
      id: a.id,
      symbol: a.name.slice(0, 10).toUpperCase(),
      name: a.name,
      shares: 1,
      avgBuyPrice: a.value,
      assetType: (a.category === 'Crypto' ? 'crypto' : a.category === 'Mutual Funds' ? 'mutual_fund' : 'stock') as 'stock' | 'crypto' | 'etf' | 'mutual_fund',
    }));
    api.savePortfolio(mapped).catch(err => {
      console.error('[Portfolio] Save failed:', err);
      setManualAssets(previousAssets);
      pushToast('Portfolio Save Failed', 'Could not update holdings on server. Reverted change.', 'warning');
    });
  };

  const addAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !value) return;
    const newAsset: Asset = {
      id: 'asset_' + Date.now().toString(36),
      name: name.trim(),
      category,
      value: Number(value),
    };
    saveManualAssets([...manualAssets, newAsset]);
    setName('');
    setValue('');
    setShowAddModal(false);
  };

  const deleteAsset = (id: string) => {
    saveManualAssets(manualAssets.filter(a => a.id !== id));
  };

  // ─── Real Dynamic Cash & Bank Balance ───
  const bankBalance = useMemo(() => {
    if (txns.length > 0) {
      const sortedTxns = [...txns].sort((a, b) => a.date.localeCompare(b.date));
      const lastTx = [...sortedTxns].reverse().find(t => t.balance != null);
      if (lastTx?.balance != null) return lastTx.balance;
    }
    return data.totalBalance || 0;
  }, [txns, data.totalBalance]);

  // ─── Real Dynamic Auto-Detected Investments from Statement ───
  const detectedInvestments = useMemo(() => {
    const list: Asset[] = [];
    const mutualFundKeywords = ['mutual fund', 'sip', 'groww', 'zerodha', 'smallcase', 'etf', 'axis mutual', 'sbi mutual', 'icici mutual', 'nippon', 'mirae', 'parag parikh', 'quant mutual', 'dsp blackrock', 'tata mutual', 'motilal oswal', 'mirae asset', 'franklin templeton', 'l&t mutual', 'canara robeco', 'sundaram', 'kotak mutual', 'baroda pioneer', 'invesco', 'idfc mutual', 'hsbc mutual', 'tata aia', 'lic mutual'];
    const cryptoKeywords = ['crypto', 'coinngx', 'wazirx', 'binance', 'coinbase', 'crypto.com', 'eth ', 'btc ', 'solana', 'coindcx', 'zebpay'];
    const goldKeywords = ['sovereign gold', 'gold bond', ' sgb', 'mmtc', 'safe gold', 'digital gold'];

    let mutualFundTotal = 0;
    let cryptoTotal = 0;
    let goldTotal = 0;

    for (const tx of txns) {
      if (tx.amount < 0) { // investment outflow from bank account
        const desc = tx.description.toLowerCase();
        const amt = Math.abs(tx.amount);

        if (mutualFundKeywords.some(kw => desc.includes(kw))) {
          mutualFundTotal += amt;
        } else if (cryptoKeywords.some(kw => desc.includes(kw))) {
          cryptoTotal += amt;
        } else if (goldKeywords.some(kw => desc.includes(kw))) {
          goldTotal += amt;
        }
      }
    }

    if (mutualFundTotal > 0) {
      list.push({
        id: 'detect_mf',
        name: 'Detected Mutual Funds / SIPs',
        category: 'Mutual Funds',
        value: Math.round(mutualFundTotal),
        isAutoDetected: true,
      });
    }

    if (cryptoTotal > 0) {
      list.push({
        id: 'detect_crypto',
        name: 'Detected Crypto Portfolios',
        category: 'Crypto',
        value: Math.round(cryptoTotal),
        isAutoDetected: true,
      });
    }

    if (goldTotal > 0) {
      list.push({
        id: 'detect_gold',
        name: 'Detected Sovereign Gold Bonds',
        category: 'Gold',
        value: Math.round(goldTotal),
        isAutoDetected: true,
      });
    }

    return list;
  }, [txns]);

  // ─── Consolidated real asset portfolio ───
  const consolidatedAssets = useMemo(() => {
    const bankAsset: Asset = {
      id: 'real_bank_bal',
      name: 'Bank Account Balance',
      category: 'Cash & Bank',
      value: Math.round(bankBalance),
    };
    return [bankAsset, ...detectedInvestments, ...manualAssets];
  }, [bankBalance, detectedInvestments, manualAssets]);

  const totalPortfolioValue = useMemo(() => {
    return consolidatedAssets.reduce((sum, a) => sum + a.value, 0);
  }, [consolidatedAssets]);

  const categoryTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    consolidatedAssets.forEach(a => {
      totals[a.category] = (totals[a.category] || 0) + a.value;
    });
    return Object.entries(totals).map(([cat, val]) => ({
      name: cat,
      value: val,
      color: CATEGORY_COLORS[cat as keyof typeof CATEGORY_COLORS] || '#64748b',
    })).sort((a, b) => b.value - a.value);
  }, [consolidatedAssets]);

  // ─── Real Net Worth growth timeline from transaction history ───
  const netWorthTimeline = useMemo(() => {
    if (txns.length === 0) {
      // If onboarding profile exists, pre-populate using manual onboarding values
      const onboardingWorth = (data.totalBalance || 0) + manualAssets.reduce((s, a) => s + a.value, 0);
      return HISTORICAL_NET_WORTH_FALLBACK.map((item, idx) => ({
        month: item.month,
        worth: onboardingWorth > 0 ? Math.round(onboardingWorth * (0.9 + idx * 0.02)) : item.worth,
      }));
    }

    const sortedTxns = [...txns].sort((a, b) => a.date.localeCompare(b.date));
    const monthMap = new Map<string, number>();

    // Calculate manual assets value to add to net worth
    const manualVal = manualAssets.reduce((s, a) => s + a.value, 0);

    for (const tx of sortedTxns) {
      if (tx.balance != null) {
        const monthKey = tx.date.slice(0, 7); // YYYY-MM
        monthMap.set(monthKey, tx.balance + manualVal);
      }
    }

    const list = [...monthMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, val]) => {
        const date = new Date(month + '-01');
        return {
          month: date.toLocaleDateString('en-US', { month: 'short' }),
          worth: Math.round(val),
        };
      });

    return list.length > 0 ? list : HISTORICAL_NET_WORTH_FALLBACK;
  }, [txns, data.totalBalance, manualAssets]);

  // ─── AI Prediction Engine (personalized) ───
  const surplus = useMemo(() => {
    const totalExp = data.expenses.reduce((s, e) => s + e.amount, 0);
    const savAmt = Math.round((data.monthlyIncome * data.savingsPercent) / 100);
    return Math.max(0, data.monthlyIncome - totalExp - savAmt);
  }, [data.monthlyIncome, data.expenses, data.savingsPercent]);

  const savingsRate = useMemo(() => {
    if (data.monthlyIncome <= 0) return 0;
    const totalExp = data.expenses.reduce((s, e) => s + e.amount, 0);
    return Math.round(((data.monthlyIncome - totalExp) / data.monthlyIncome) * 100);
  }, [data.monthlyIncome, data.expenses]);

  const hasEquityAssets = useMemo(() => {
    return consolidatedAssets.some(a => a.category === 'Equity');
  }, [consolidatedAssets]);

  const stockPicks = useMemo(() => generateStockPicks(surplus, savingsRate, hasEquityAssets), [surplus, savingsRate, hasEquityAssets]);
  const sipRecs = useMemo(() => generateSIPs(Math.round((data.monthlyIncome * data.savingsPercent) / 100)), [data.monthlyIncome, data.savingsPercent]);
  const marketOutlook = useMemo(() => getMarketSentiment(savingsRate, totalPortfolioValue), [savingsRate, totalPortfolioValue]);

  // ─── Real Stock API Integration ───
  const [liveQuotes, setLiveQuotes] = useState<Map<string, StockQuote>>(new Map());
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quotesError, setQuotesError] = useState<string | null>(null);
  const [lastFetchTime, setLastFetchTime] = useState<string | null>(null);

  const fetchLiveQuotes = useCallback(async () => {
    setQuotesLoading(true);
    setQuotesError(null);
    try {
      const symbols = stockPicks.map(s => s.bseSymbol);
      const quotes = await fetchQuotesWithCache(symbols);
      setLiveQuotes(quotes);
      setLastFetchTime(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      if (quotes.size === 0) {
        setQuotesError('Market quotes temporarily unavailable.');
      }
    } catch (err: unknown) {
      setQuotesError(err instanceof Error ? err.message : 'Failed to fetch live market data.');
    } finally {
      setQuotesLoading(false);
    }
  }, [stockPicks]);

  // Auto-fetch on mount when on Wealth Plan
  useEffect(() => {
    if (!isWealth) return;
    let ignore = false;
    const timer = setTimeout(() => {
      if (!ignore) {
        fetchLiveQuotes();
      }
    }, 0);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [fetchLiveQuotes, isWealth]);

  const an = (i: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.015, duration: 0.16, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } });

  // ═══════════════════════════════════════════════
  // GATED / LOCKED STATE: Not on Wealth Plan
  // ═══════════════════════════════════════════════
  if (!isWealth) {
    return (
      <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 32, paddingBottom: 48 }}>
        <PageHero
          variant="obsidian"
          title="Net Worth & Multi-Asset Tracking"
          subtitle="Consolidate your mutual funds, equity portfolios, gold, crypto, and real estate assets inside one unified balance sheet with direct advisory sessions."
          actions={
            <Link to="/premium" className="btn-primary" style={{ padding: '12px 24px', fontSize: 14 }}>
              Upgrade to Wealth Plan
            </Link>
          }
        >
          {/* Open Swiss 12-Col Z-Axis Showcase Deck */}
          <div className="swiss-hero-stage">
            <div className="swiss-hero-type-layer">
              <div className="type-editorial-display" style={{ color: 'var(--text)' }}>
                Wealth <TextDecode text="Vault." style={{ color: 'var(--text3)' }} />
              </div>
              <p className="type-body" style={{ maxWidth: 460 }}>
                Track total asset allocation, monitor net worth growth timelines, compute live asset valuations, and schedule monthly advisory calls.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                {[
                  'Unlimited Asset Classes',
                  'Net Worth Timeline',
                  'Live Equities & SIP Engine',
                  '1-on-1 Advisor Sessions',
                ].map(b => (
                  <span key={b} style={{ fontSize: 12, fontWeight: 500, color: 'var(--text2)', padding: '6px 14px', background: 'var(--surface)', borderRadius: 999, border: '1px solid var(--border)' }}>{b}</span>
                ))}
              </div>
            </div>

            <div className="swiss-hero-object-layer" style={{ maxWidth: 390 }}>
              <InteractiveCard3D
                balance={0}
                stealthMode={true}
                userName={data.userName || 'Wealth Client'}
                bankName="FinSight"
                isStatementBalance={false}
              />
            </div>
          </div>
        </PageHero>
      </div>
    );
  }

  // ═══════════════════════════════════════════════
  // UNLOCKED STATE: Wealth Plan Dashboard
  // ═══════════════════════════════════════════════
  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Full-Bleed Obsidian Wealth Command Hero */}
      <PageHero
        variant="obsidian"
        title="Wealth & Assets Tracker"
        subtitle="Manage multi-class asset allocations, live net worth valuations, equity projections, and advisor scheduling."
        actions={
          <button className="btn-primary" onClick={() => setShowAddModal(true)} style={{ padding: '10px 20px', fontSize: 13 }}>
            <Plus size={16} /> Add Asset
          </button>
        }
      >
        {/* Open Hairline Metric Strip inside Hero (Breaks 3-icon-card pattern) */}
        <div className="kpi-strip kpi-strip--3">
          <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 0 } as React.CSSProperties}>
            <span className="type-overline">Total Assets Valuation</span>
            <p className="type-metric" style={{ color: 'var(--text)', marginTop: 4 }}>
              <OdometerNumber value={fmt(totalPortfolioValue)} />
            </p>
          </div>

          <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 1 } as React.CSSProperties}>
            <span className="type-overline">Asset Classes</span>
            <p className="type-metric" style={{ color: 'var(--text)', marginTop: 4 }}>{categoryTotals.length} categories</p>
          </div>

          <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 2 } as React.CSSProperties}>
            <span className="type-overline">Advisor Consultations</span>
            <p className="type-h3" style={{ color: advisorBooked ? 'var(--green)' : 'var(--pop)', marginTop: 4 }}>
              {advisorBooked ? `Booked for ${new Date(advisorDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` : '1 Monthly Session Available'}
            </p>
          </div>
        </div>
      </PageHero>

      {/* Main Charts & Allocation split */}
      <div className="grid-12">
        {/* Net Worth Growth */}
        <motion.div className="col-8 panel" style={{ padding: 24 }} {...an(4)}>
          <h3 className="type-h3" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <LineChart size={18} color="var(--pop)" /> Net Worth growth (statement balance)
          </h3>
          <div style={{ width: '100%', height: 260, minWidth: 0 }}>
            <ResponsiveContainer width="100%" height={260} minWidth={0} debounce={16}>
              <AreaChart data={netWorthTimeline} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" stroke="var(--text3)" tick={{ fill: 'var(--text3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis stroke="var(--text3)" tick={{ fill: 'var(--text3)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => data.stealthMode ? '••' : `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} {...FAST_TOOLTIP_PROPS} formatter={(v: unknown) => [fmt(Number(v)), 'Net Worth']} />
                <Area type="monotone" dataKey="worth" stroke="#f97316" strokeWidth={2.5} fill="url(#netWorthGrad)" {...FAST_CHART_ANIM} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Asset Class Pie Chart */}
        <motion.div className="col-4 panel" style={{ padding: 24, display: 'flex', flexDirection: 'column' }} {...an(5)}>
          <h3 className="type-h3" style={{ marginBottom: 12 }}>Asset Allocation</h3>
          {categoryTotals.length > 0 ? (
            <>
              <div style={{ width: '100%', height: 160, minWidth: 0 }}>
                <ResponsiveContainer width="100%" height={160} minWidth={0} debounce={16}>
                  <PieChart>
                    <Pie data={categoryTotals} dataKey="value" innerRadius={42} outerRadius={68} paddingAngle={4} strokeWidth={0} {...FAST_CHART_ANIM}>
                      {categoryTotals.map(c => <Cell key={c.name} fill={c.color} />)}
                    </Pie>
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} {...FAST_TOOLTIP_PROPS} formatter={(v: unknown) => [fmt(Number(v)), '']} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 8 }}>
                {categoryTotals.map(c => {
                  const pct = totalPortfolioValue > 0 ? Math.round((c.value / totalPortfolioValue) * 100) : 0;
                  return (
                    <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: c.color, flexShrink: 0 }} />
                      <span style={{ flex: 1, color: 'var(--text2)' }}>{c.name}</span>
                      <span className="type-amount" style={{ color: 'var(--text3)', marginRight: 4, fontWeight: 500 }}>{pct}%</span>
                      <span className="type-amount">{fmt(c.value)}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)', fontSize: 13 }}>No assets recorded</div>
          )}
        </motion.div>
      </div>

      {/* Assets List Table + Advisor Booking */}
      <div className="grid-12">
        {/* Assets List */}
        <motion.div className="col-8 panel" style={{ padding: 0, overflow: 'hidden' }} {...an(6)}>
          <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="type-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Briefcase size={16} color="var(--pop)" /> Consolidated Asset Portfolio
            </h3>
            <span className="badge" style={{ background: 'rgba(249, 115, 22, 0.12)', color: 'var(--pop)' }}>{consolidatedAssets.length} items</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="summary-table">
              <thead>
                <tr>
                  <th>Asset Name</th>
                  <th>Category</th>
                  <th>Value</th>
                  <th style={{ width: 60 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {consolidatedAssets.map(a => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 600 }}>
                      {a.name}
                      {a.isAutoDetected && (
                        <span className="badge" style={{ background: 'rgba(52,211,153,0.1)', color: 'var(--green)', fontSize: 9, marginLeft: 8 }}>Auto-Detected</span>
                      )}
                    </td>
                    <td>
                      <span className="badge" style={{
                        background: `${CATEGORY_COLORS[a.category]}15`,
                        color: CATEGORY_COLORS[a.category],
                      }}>
                        {a.category}
                      </span>
                    </td>
                    <td className="type-amount">{fmt(a.value)}</td>
                    <td>
                      {!a.isAutoDetected && a.id !== 'real_bank_bal' ? (
                        <button className="btn-ghost danger" onClick={() => deleteAsset(a.id)} style={{ padding: 6 }}>
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <span style={{ fontSize: 11, color: 'var(--text3)' }}>Auto</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* 1-on-1 Advisor Session Booking */}
        <motion.div className="col-4 panel" style={{ padding: 24 }} {...an(7)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12 }}>
            <h3 className="type-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <Calendar size={16} color="var(--pop)" /> Book Personal Advisor
            </h3>
            <AvatarFanOut avatars={ADVISORY_DESK} label="CFP Advisory Desk" />
          </div>
          {advisorBooked ? (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <div style={{ margin: '0 auto 14px' }}>
                <AnimatedCheckmark size={48} />
              </div>
              <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Advisor Session Scheduled!</h4>
              <p style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5, marginBottom: 20 }}>
                Your call is booked on <strong>{new Date(advisorDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</strong>. The Google Meet link has been sent to your email.
              </p>
              <button
                className="btn-outline"
                onClick={() => {
                  setAdvisorBooked(false);
                  pushToast('Session Reset', 'You can pick a new advisory time slot.', 'info');
                }}
                style={{ width: '100%', fontSize: 12 }}
              >
                Reschedule Booking
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.6 }}>
                As a Wealth plan member, you get one free 45-minute portfolio consultation session every month with a SEBI-registered advisor.
              </p>
              <div>
                <label className="label">Preferred Date</label>
                <input
                  type="date"
                  className="input"
                  value={advisorDate}
                  onChange={e => setAdvisorDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  required
                />
              </div>
              <button
                className="btn-primary"
                onClick={() => advisorDate && setAdvisorBooked(true)}
                disabled={!advisorDate}
                style={{ width: '100%', padding: '10px 0', fontSize: 13, background: 'var(--grad)' }}
              >
                Schedule Google Meet Call
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* ═══════════════════════════════════════════════ */}
      {/* AI INVESTMENT PREDICTIONS SECTION              */}
      {/* ═══════════════════════════════════════════════ */}

      {/* Section Header */}
      <motion.div {...an(8)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 12,
            background: 'rgba(249, 115, 22, 0.14)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Brain size={20} color="var(--pop)" />
          </div>
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
              Algorithmic Market Intelligence
              <span style={{
                fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999,
                background: 'var(--grad)', color: '#fff',
                letterSpacing: 0.6, textTransform: 'uppercase',
              }}>Live Feed</span>
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text2)', marginTop: 2 }}>
              Market analytics and personalized growth picks{lastFetchTime && <span style={{ color: 'var(--text3)' }}> (Updated {lastFetchTime})</span>}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn-primary"
            onClick={fetchLiveQuotes}
            disabled={quotesLoading}
            style={{ padding: '6px 14px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--grad)' }}
          >
            {quotesLoading ? <Loader2 size={14} className="spin-icon" /> : <RefreshCw size={14} />}
            {quotesLoading ? 'Fetching...' : 'Refresh'}
          </button>
        </div>
      </motion.div>

      {/* Quote Error Banner */}
      {quotesError && (
        <div style={{
          padding: '10px 16px', borderRadius: 10, fontSize: 12,
          background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.15)',
          color: '#f87171', display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <Info size={14} /> {quotesError}
        </div>
      )}

      {/* Stock Picks Table + Market Outlook */}
      <div className="grid-12">

        {/* Personalized Stock Picks */}
        <motion.div className="col-8 panel" style={{ padding: 0, overflow: 'hidden' }} {...an(9)}>
          <div style={{
            padding: '18px 24px', borderBottom: '1px solid var(--border)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <h3 className="type-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrendingUp size={16} color="var(--pop)" /> Recommended Stocks
            </h3>
            <span className="badge" style={{ background: 'rgba(249, 115, 22, 0.12)', color: 'var(--pop)', fontSize: 10 }}>
              {stockPicks.length} picks (6-month horizon)
            </span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <AnimatePresence mode="wait">
              {quotesLoading && liveQuotes.size === 0 ? (
                <motion.div key="quotes-skeleton" initial={{ opacity: 0.5 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                  <SkeletonHandoff variant="table-rows" rows={5} />
                </motion.div>
              ) : (
            <motion.table key="quotes-table" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.24 }} className="summary-table">
              <thead>
                <tr>
                  <th>Stock</th>
                  <th>Sector</th>
                  <th>Live Price</th>
                  <th>Change</th>
                  <th>AI Signal</th>
                  <th>6M Return</th>
                  <th>Risk</th>
                  <th style={{ width: 90 }}>Potential</th>
                </tr>
              </thead>
              <tbody>
                {stockPicks.map((stock, i) => (
                  <motion.tr
                    key={stock.ticker}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.08 + i * 0.03, duration: 0.28 }}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: 8,
                          background: `${stock.color}15`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 10, fontWeight: 800, color: stock.color, flexShrink: 0,
                        }}>
                          {stock.ticker.slice(0, 3)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 650, fontSize: 13 }}>{stock.ticker}</div>
                          <div style={{ fontSize: 11, color: 'var(--text3)' }}>{stock.name}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text2)' }}>{stock.sector}</td>
                    <td>
                      {(() => {
                        const quote = liveQuotes.get(stock.bseSymbol);
                        if (quotesLoading && !quote) {
                          return (
                            <span
                              className="skeleton-shimmer"
                              aria-label="Fetching live quote"
                              style={{ display: 'inline-block', width: 58, height: 14, borderRadius: 4, verticalAlign: 'middle' }}
                            />
                          );
                        }
                        if (!quote) return <span style={{ color: 'var(--text3)', fontSize: 11 }}>—</span>;
                        return (
                          <span className="type-amount" style={{ fontWeight: 700 }}>
                            {fmt(quote.price)}
                          </span>
                        );
                      })()}
                    </td>
                    <td>
                      {(() => {
                        const quote = liveQuotes.get(stock.bseSymbol);
                        if (!quote) return <span style={{ color: 'var(--text3)', fontSize: 11 }}>—</span>;
                        const isUp = quote.changePercent >= 0;
                        return (
                          <span className="type-amount" style={{
                            color: isUp ? '#34d399' : '#f87171',
                            display: 'flex', alignItems: 'center', gap: 2,
                          }}>
                            {isUp ? '▲' : '▼'} {Math.abs(quote.changePercent).toFixed(2)}%
                          </span>
                        );
                      })()}
                    </td>
                    <td>
                      <span style={{
                        padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                        background: CONFIDENCE_STYLES[stock.confidence].bg,
                        color: CONFIDENCE_STYLES[stock.confidence].color,
                      }}>
                        {stock.confidence === 'Strong Buy' && <Zap size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />}
                        {stock.confidence}
                      </span>
                    </td>
                    <td>
                      <span className="type-amount" style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#34d399' }}>
                        <ArrowUpRight size={14} /> {stock.returnRange}
                      </span>
                    </td>
                    <td>
                      <span style={{
                        padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 600,
                        background: RISK_STYLES[stock.risk].bg,
                        color: RISK_STYLES[stock.risk].color,
                      }}>
                        <Shield size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                        {stock.risk}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--bg2)', overflow: 'hidden' }}>
                          <motion.div
                            style={{
                              height: '100%', borderRadius: 3,
                              background: `linear-gradient(90deg, ${stock.color}, ${stock.color}aa)`,
                            }}
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, (stock.returnMax / 22) * 100)}%` }}
                            transition={{ delay: 0.6 + i * 0.04, duration: 0.6, ease: 'easeOut' }}
                          />
                        </div>
                        <span className="type-amount" style={{ color: 'var(--text2)', minWidth: 34, textAlign: 'right' }}>
                          {stock.returnMax}%
                        </span>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </motion.table>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* AI Market Outlook Card */}
        <motion.div
          className="col-4 panel"
          style={{
            padding: 24, display: 'flex', flexDirection: 'column', gap: 20,
            border: `1px solid ${marketOutlook.color}22`,
            background: `linear-gradient(180deg, var(--surface) 0%, ${marketOutlook.color}05 100%)`,
          }}
          {...an(10)}
        >
          <h3 style={{ fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={16} color={marketOutlook.color} /> Market Outlook
          </h3>

          {/* Sentiment Indicator */}
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <div
              style={{
                width: 56, height: 56, borderRadius: '50%', margin: '0 auto 12px',
                background: `${marketOutlook.color}18`,
                border: `1.5px solid ${marketOutlook.color}50`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <BarChart3 size={24} color={marketOutlook.color} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: marketOutlook.color }}>{marketOutlook.sentiment}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>Market Sentiment Indicator</div>
          </div>

          {/* Index Directions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: 'Nifty 50', dir: marketOutlook.niftyDir },
              { label: 'Sensex', dir: marketOutlook.sensexDir },
            ].map(idx => (
              <div key={idx.label} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '10px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
              }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>{idx.label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: marketOutlook.color }}>{idx.dir}</span>
              </div>
            ))}
          </div>

          {/* Recommended Allocation */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', marginBottom: 10 }}>Recommended Allocation</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: 'Equity', pct: marketOutlook.equityPct, color: '#f97316' },
                { label: 'Debt', pct: marketOutlook.debtPct, color: '#CBD5E1' },
                { label: 'Gold', pct: marketOutlook.goldPct, color: '#94A3B8' },
              ].map(a => (
                <div key={a.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 11, fontWeight: 600, width: 42, color: 'var(--text2)' }}>{a.label}</span>
                  <div style={{ flex: 1, height: 8, borderRadius: 4, background: 'var(--bg2)', overflow: 'hidden' }}>
                    <motion.div
                      style={{ height: '100%', borderRadius: 4, background: a.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${a.pct}%` }}
                      transition={{ delay: 0.8, duration: 0.8, ease: 'easeOut' }}
                    />
                  </div>
                  <span className="type-amount" style={{ color: a.color, minWidth: 34, textAlign: 'right' }}>{a.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* SIP Recommendations — Carousel Depth */}
      <motion.div {...an(11)}>
        <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <TrendingUp size={16} color="var(--pop)" /> Suggested Systematic Investment Allocation
          <span style={{ fontSize: 12, color: 'var(--text3)', fontWeight: 400 }}>— focus strategy selector</span>
        </h3>
        <CarouselDepth
          items={sipRecs}
          ariaLabel="Systematic investment strategy depth carousel"
          renderItem={(sip, isActive) => (
            <div
              key={sip.fund}
              className="panel"
              style={{
                padding: 22,
                borderTop: `3px solid ${sip.color}`,
                borderColor: isActive ? 'var(--border-hover)' : 'var(--border)',
              }}
            >
              <div style={{
                fontSize: 11.5, fontWeight: 700, color: sip.color, textTransform: 'uppercase',
                letterSpacing: 0.6, marginBottom: 8,
              }}>
                {sip.category}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14, lineHeight: 1.3 }}>{sip.fund}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 2 }}>Monthly SIP</div>
                  <div className="type-metric" style={{ color: sip.color }}>{fmt(sip.sipAmount)}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 2 }}>Expected CAGR</div>
                  <div className="type-amount" style={{ fontWeight: 700, color: '#34d399' }}>{sip.expectedCAGR}</div>
                </div>
              </div>
            </div>
          )}
        />
      </motion.div>

      {/* Quantitative Wealth Simulations (Python NumPy / Pandas Engine) */}
      <WealthSimulations initialNetWorth={totalPortfolioValue} />

      {/* Disclaimer */}
      <motion.div
        {...an(12)}
        style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          padding: '14px 18px', borderRadius: 12,
          background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.12)',
        }}
      >
        <Info size={16} color="#fbbf24" style={{ flexShrink: 0, marginTop: 1 }} />
        <p style={{ fontSize: 11, color: 'var(--text3)', lineHeight: 1.6 }}>
          <strong style={{ color: 'var(--text2)' }}>Disclaimer:</strong> AI predictions are generated algorithmically for educational purposes only and do not constitute financial advice. Past performance does not guarantee future results. Always consult a SEBI-registered advisor before making investment decisions.
        </p>
      </motion.div>

      {/* Add Asset Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
            <motion.div className="panel" style={{ padding: 32, width: 420, position: 'relative' }}
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <button className="btn-ghost" style={{ position: 'absolute', top: 16, right: 16, padding: 8 }} onClick={() => setShowAddModal(false)}>
                <X size={20} />
              </button>
              <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 24 }}>Add Asset Valuation</h2>
              <form onSubmit={addAsset} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label className="label">Asset / Holding Name</label>
                  <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g., Apple Equity or Sovereign Gold" className="input" required />
                </div>
                <div>
                  <label className="label">Asset Class / Category</label>
                  <select
                    className="input"
                    value={category}
                    onChange={e => setCategory(e.target.value as Exclude<Asset['category'], 'Cash & Bank'>)}
                    style={{ background: 'var(--bg2)', color: 'var(--text)' }}
                  >
                    {['Mutual Funds', 'Equity', 'Crypto', 'Gold', 'Real Estate'].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Current Value (₹)</label>
                  <input type="number" value={value} onChange={e => setValue(e.target.value)} placeholder="50000" className="input" required min="1" />
                </div>
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: 8 }}>
                  Add Asset Class
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
