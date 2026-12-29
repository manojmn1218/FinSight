import React, { useCallback, useMemo } from 'react';
import { Lightbulb, TrendingUp, TrendingDown, AlertCircle, ArrowRight, ShoppingBag, RefreshCw, PiggyBank, CalendarDays, Flame, Target, CreditCard, Wallet, Lock } from 'lucide-react';
import { motion } from 'framer-motion';
import { useFinance } from '../context/FinanceContext';
import { CATEGORY_CONFIG } from '../utils/types';
import { Link } from 'react-router-dom';
import { formatCurrency } from '../utils/format';
import PageHero from '../components/PageHero';

export default function InsightsPage() {
  const { data, totalExpenses, budget } = useFinance();
  const fmt = useCallback((n: number) => formatCurrency(n, !!data.stealthMode), [data.stealthMode]);
  const usedPct = data.monthlyIncome > 0 ? Math.round((totalExpenses / data.monthlyIncome) * 100) : 0;
  const txns = useMemo(() => data.transactions || [], [data.transactions]);
  const hasTxns = txns.length > 0;

  // --- Build rich, transaction-based insights ---
  const insights = useMemo(() => {
    const results: { icon: React.ElementType; title: string; desc: string; color: string; bg: string; link?: string }[] = [];

    if (!hasTxns) {
      // Onboarding-only insights
      results.push({
        icon: TrendingUp,
        title: 'Spending Analysis',
        desc: usedPct > 0
          ? `You're using ${usedPct}% of your income on expenses. ${usedPct > 70 ? 'Consider reducing non-essential categories.' : 'Great balance — you have room for savings!'}`
          : 'Complete your onboarding to get personalized spending analysis.',
        color: '#34d399', bg: 'rgba(52,211,153,0.08)',
      });
      results.push({
        icon: AlertCircle,
        title: 'Budget Alert',
        desc: budget >= 0
          ? `Your remaining monthly budget is ${fmt(budget)}. You're within safe limits.`
          : `Warning: Your expenses exceed your budget by ${fmt(Math.abs(budget))}. Consider cutting back.`,
        color: budget >= 0 ? '#f0b429' : '#f87171',
        bg: budget >= 0 ? 'rgba(240,180,41,0.08)' : 'rgba(248,113,113,0.08)',
      });
      results.push({
        icon: Lightbulb,
        title: 'Savings Tip',
        desc: data.totalBalance > 0
          ? `You have ${fmt(data.totalBalance)} in savings. Consider investing a portion in a high-yield savings account or mutual fund for better returns.`
          : 'Start building your emergency fund — aim for at least 3 months of expenses.',
        color: 'var(--pop)', bg: 'rgba(234, 88, 12, 0.08)',
      });
      return results;
    }

    // --- Transaction-powered insights ---
    const income = txns.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const expenses = txns.filter(t => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);
    const net = income - expenses;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;

    // Category breakdown
    const catMap: Record<string, number> = {};
    txns.filter(t => t.amount < 0).forEach(t => { catMap[t.category] = (catMap[t.category] || 0) + Math.abs(t.amount); });
    const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

    // Monthly breakdown
    const monthMap: Record<string, { income: number; expense: number }> = {};
    txns.forEach(t => {
      const m = t.date.slice(0, 7);
      if (!monthMap[m]) monthMap[m] = { income: 0, expense: 0 };
      if (t.amount >= 0) monthMap[m].income += t.amount;
      else monthMap[m].expense += Math.abs(t.amount);
    });
    const months = Object.entries(monthMap).sort(([a], [b]) => a.localeCompare(b));
    const avgMonthlyExpense = months.length > 0 ? Math.round(months.reduce((s, [, d]) => s + d.expense, 0) / months.length) : 0;

    // 1. Overview
    results.push({
      icon: Wallet,
      title: 'Financial Overview',
      desc: `From ${txns.length} transactions: Total income ${fmt(income)}, total expenses ${fmt(expenses)}, net ${net >= 0 ? 'surplus' : 'deficit'} of ${fmt(net)}. ${months.length > 1 ? `Avg monthly spend: ${fmt(avgMonthlyExpense)}.` : ''}`,
      color: 'var(--pop)', bg: 'rgba(234, 88, 12, 0.1)',
      link: '/reports',
    });

    // 2. Top spending category
    if (sortedCats.length > 0) {
      const [topCat, topAmt] = sortedCats[0];
      const topPct = expenses > 0 ? Math.round((topAmt / expenses) * 100) : 0;
      const cfg = CATEGORY_CONFIG[topCat as keyof typeof CATEGORY_CONFIG];
      results.push({
        icon: ShoppingBag,
        title: `Top Spend: ${topCat} (${topPct}%)`,
        desc: `${fmt(topAmt)} spent on ${topCat}, making up ${topPct}% of all expenses.${sortedCats.length > 1 ? ` Runner-up: ${sortedCats[1][0]} at ${fmt(sortedCats[1][1])}.` : ''} ${topPct > 40 ? 'This category accounts for over 40% of your total spend.' : ''}`,
        color: cfg?.color || 'var(--pop)',
        bg: cfg?.bg || 'rgba(234, 88, 12, 0.1)',
        link: '/analytics',
      });
    }

    // 3. Savings rate
    results.push({
      icon: PiggyBank,
      title: savingsRate >= 20 ? `Strong Savings: ${savingsRate}%` : `Low Savings: ${savingsRate}%`,
      desc: savingsRate >= 30
        ? `Savings rate is ${savingsRate}% of income (${fmt(net)}), above the standard 20% benchmark.`
        : savingsRate >= 20
          ? `Steady savings rate at ${savingsRate}%, meeting the 20% target.`
          : savingsRate >= 0
            ? `Savings rate is ${savingsRate}%, below the 20% target. Saving ${fmt(income * 0.2 - net)} more reaches the target.`
            : `Expenses exceed income by ${fmt(Math.abs(net))}. Review top expense categories to rebalance cash flow.`,
      color: savingsRate >= 20 ? 'var(--green)' : savingsRate >= 0 ? 'var(--amber)' : 'var(--red)',
      bg: savingsRate >= 20 ? 'rgba(21,128,61,0.1)' : savingsRate >= 0 ? 'rgba(180,83,9,0.1)' : 'rgba(220,38,38,0.1)',
    });

    // 4. Spending trend (if multiple months)
    if (months.length >= 2) {
      const lastMonth = months[months.length - 1];
      const prevMonth = months[months.length - 2];
      const change = lastMonth[1].expense - prevMonth[1].expense;
      const changePct = prevMonth[1].expense > 0 ? Math.round((change / prevMonth[1].expense) * 100) : 0;
      const lastLabel = new Date(lastMonth[0] + '-01').toLocaleDateString('en-US', { month: 'long' });
      const prevLabel = new Date(prevMonth[0] + '-01').toLocaleDateString('en-US', { month: 'long' });

      results.push({
        icon: change > 0 ? TrendingUp : TrendingDown,
        title: change > 0 ? `Spending Up ${Math.abs(changePct)}%` : `Spending Down ${Math.abs(changePct)}%`,
        desc: change > 0
          ? `Spending rose from ${fmt(prevMonth[1].expense)} in ${prevLabel} to ${fmt(lastMonth[1].expense)} in ${lastLabel} (+${Math.abs(changePct)}%).`
          : `Spending dropped from ${fmt(prevMonth[1].expense)} in ${prevLabel} to ${fmt(lastMonth[1].expense)} in ${lastLabel} (−${Math.abs(changePct)}%).`,
        color: change > 0 ? '#f87171' : '#34d399',
        bg: change > 0 ? 'rgba(248,113,113,0.08)' : 'rgba(52,211,153,0.08)',
        link: '/reports',
      });
    }

    // 5. Largest single transaction
    const largestExpense = txns.filter(t => t.amount < 0).sort((a, b) => a.amount - b.amount)[0];
    if (largestExpense) {
      results.push({
        icon: CreditCard,
        title: 'Biggest Single Expense',
        desc: `Your largest single transaction was ${fmt(Math.abs(largestExpense.amount))} for "${largestExpense.description.slice(0, 50)}" on ${new Date(largestExpense.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}.`,
        color: '#f472b6',
        bg: 'rgba(244,114,182,0.08)',
        link: '/transactions',
      });
    }

    // 6. Recurring payments
    const recurringTxns = txns.filter(t => t.isRecurring);
    const recurringTotal = recurringTxns.reduce((s, t) => s + Math.abs(t.amount), 0);
    if (recurringTxns.length > 0) {
      results.push({
        icon: RefreshCw,
        title: `${recurringTxns.length} Recurring Payments (${fmt(recurringTotal)})`,
        desc: `We detected ${recurringTxns.length} recurring transactions totaling ${fmt(recurringTotal)}. Review them to identify unused subscriptions or services you can downgrade.`,
        color: '#f0b429',
        bg: 'rgba(240,180,41,0.08)',
        link: '/analytics',
      });
    }

    // 7. Emergency fund check
    if (data.totalBalance > 0) {
      const monthsCovered = avgMonthlyExpense > 0 ? Math.round(data.totalBalance / avgMonthlyExpense) : 0;
      results.push({
        icon: Target,
        title: monthsCovered >= 6 ? '✅ Emergency Fund: Healthy' : monthsCovered >= 3 ? '🟡 Emergency Fund: Adequate' : '🔴 Emergency Fund: Low',
        desc: monthsCovered > 0
          ? `Your balance of ${fmt(data.totalBalance)} covers ~${monthsCovered} month(s) of expenses at your avg spend of ${fmt(avgMonthlyExpense)}/mo. ${monthsCovered < 3 ? 'Aim for at least 3-6 months of coverage.' : monthsCovered < 6 ? 'You\'re close to the 6-month target — keep going!' : 'Excellent cushion! Consider investing the surplus.'}`
          : `Build an emergency fund of at least ${fmt(avgMonthlyExpense * 3)} (3 months of expenses).`,
        color: monthsCovered >= 6 ? '#34d399' : monthsCovered >= 3 ? '#f0b429' : '#f87171',
        bg: monthsCovered >= 6 ? 'rgba(52,211,153,0.08)' : monthsCovered >= 3 ? 'rgba(240,180,41,0.08)' : 'rgba(248,113,113,0.08)',
      });
    }

    // 8. Spending days analysis
    const dayMap: Record<string, number> = {};
    txns.filter(t => t.amount < 0).forEach(t => {
      const day = new Date(t.date).toLocaleDateString('en-US', { weekday: 'long' });
      dayMap[day] = (dayMap[day] || 0) + Math.abs(t.amount);
    });
    const topDay = Object.entries(dayMap).sort((a, b) => b[1] - a[1])[0];
    if (topDay) {
      results.push({
        icon: CalendarDays,
        title: `Highest Spending Day: ${topDay[0]}`,
        desc: `${topDay[0]} is your highest spending day with ${fmt(topDay[1])} total recorded expenses.`,
        color: '#60a5fa',
        bg: 'rgba(96,165,250,0.08)',
      });
    }

    // 9. Category diversity
    if (sortedCats.length >= 3) {
      const top3Pct = expenses > 0 ? Math.round(((sortedCats[0][1] + sortedCats[1][1] + sortedCats[2][1]) / expenses) * 100) : 0;
      if (top3Pct > 80) {
        results.push({
          icon: Flame,
          title: `Top 3 Categories = ${top3Pct}% of Spend`,
          desc: `${sortedCats[0][0]}, ${sortedCats[1][0]}, and ${sortedCats[2][0]} account for ${top3Pct}% of your total expenses.`,
          color: '#fb923c',
          bg: 'rgba(251,146,60,0.08)',
          link: '/analytics',
        });
      }
    }

    return results;
  }, [hasTxns, txns, usedPct, budget, data.totalBalance, fmt]);

  if (data.currentPlan === 'Basic') {
    return (
      <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <PageHero
          variant="editorial"
          eyebrow={<><Lock size={12} /><span>Pro Intelligence Tier</span></>}
          title="AI Insights"
          subtitle="Automated anomaly alerts, recurring bill telemetry, and actuarial cash-flow forecasts powered by your ledger."
          actions={
            <Link to="/premium" className="btn-primary" style={{ padding: '12px 24px', fontSize: 14 }}>
              Upgrade to Pro
            </Link>
          }
        />
        <div className="glass-layer-2" style={{ padding: 32, textAlign: 'center', maxWidth: 640, margin: '0 auto', width: '100%' }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: 'rgba(234,88,12,0.1)', color: 'var(--pop)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <Lock size={28} />
          </div>
          <h2 className="type-h2" style={{ marginBottom: 8 }}>Unlock Smart Financial Intelligence</h2>
          <p className="type-body" style={{ maxWidth: 440, margin: '0 auto 24px' }}>
            AI Insights analyzes your statements to flag unusual transactions, track recurring subscription charges, and project cash flow trends.
          </p>
          <div style={{ display: 'flex', gap: 24, justifyContent: 'center', fontSize: 12, color: 'var(--text3)', flexWrap: 'wrap' }}>
            <span>Saving Predictions</span>
            <span>Creep Alerts</span>
            <span>Tax Optimization</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHero
        variant="editorial"
        eyebrow={<><Lightbulb size={12} /><span>Actuarial Telemetry</span></>}
        title="AI Insights"
        subtitle={
          hasTxns
            ? `${insights.length} personalized financial signals derived from ${txns.length} analyzed transactions.`
            : 'Personalized financial recommendations tuned to your cash flow.'
        }
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {insights.map((ins, i) => {
          const Icon = ins.icon;
          const content = (
            <motion.div
              key={ins.title}
              className="panel panel-glow"
              style={{ padding: '24px', display: 'flex', gap: 16, alignItems: 'flex-start', borderLeft: `3px solid ${ins.color}`, cursor: ins.link ? 'pointer' : 'default', textDecoration: 'none', color: 'inherit' }}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.06, duration: 0.35, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] }}
            >
              <div style={{ padding: 12, background: ins.bg, borderRadius: 12, color: ins.color, flexShrink: 0 }}>
                <Icon size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 className="type-h3" style={{ marginBottom: 4 }}>{ins.title}</h3>
                <p className="type-body">{ins.desc}</p>
              </div>
              <ArrowRight size={16} style={{ color: 'var(--text3)', flexShrink: 0, marginTop: 4 }} />
            </motion.div>
          );

          return ins.link
            ? <Link key={ins.title} to={ins.link} style={{ textDecoration: 'none', color: 'inherit' }}>{content}</Link>
            : content;
        })}
      </div>
    </div>
  );
}
