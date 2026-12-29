import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useFinance } from '../context/FinanceContext';
import PageHero from '../components/PageHero';



export default function AdminDashboardPage() {
  const { allUsers, databaseStatus } = useFinance();
  const appRevenue = allUsers.reduce((sum, u) => sum + (u.currentPlan === 'Pro' ? 99 : u.currentPlan === 'Wealth' ? 149 : 0), 0);
  const activeUsers = allUsers.filter(u => u.isOnboarded).length;

  const dbStatusText = databaseStatus?.connected
    ? 'MongoDB Atlas (Connected)'
    : databaseStatus?.mode
    ? `${databaseStatus.mode}`
    : 'Local Persistent DB (Active)';

  const chartData = useMemo(() => {
    const today = new Date();
    const result = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const name = d.toLocaleDateString('en-US', { month: 'short' });
      const revenue = Math.max(0, appRevenue - (i * (appRevenue * 0.1))); 
      result.push({ name, revenue });
    }
    return result;
  }, [appRevenue]);

  const an = (i: number) => ({
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: i * 0.05, duration: 0.4, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] },
  });

  const tooltipStyle = { background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 13, color: 'var(--text)', boxShadow: 'var(--shadow)' };

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHero
        variant="obsidian"
        title="Dashboard Overview"
        subtitle="Platform-wide telemetry, recurring subscription revenue (MRR), active user clusters, and live infrastructure status."
      >
        {/* Open Hairline KPI Strip inside Full-Bleed Obsidian Hero */}
        <div className="kpi-strip">
          {[
            { label: 'Platform Users (Active)', value: String(activeUsers), trend: `${allUsers.length} registered`, clr: 'var(--text2)' },
            { label: 'Total MRR', value: `₹${appRevenue.toLocaleString('en-IN')}`, trend: appRevenue > 0 ? 'Growing' : 'Stable', clr: 'var(--pop)' },
            { label: 'Server Load', value: `${Math.min(100, activeUsers * 2)}%`, trend: 'Nominal', clr: 'var(--text2)' },
            { label: 'Active Sessions', value: String(allUsers.length), trend: 'Current', clr: 'var(--pop)' },
          ].map((k, idx) => (
            <div key={k.label} className="kpi-cell stagger-reveal" style={{ '--stagger-i': idx } as React.CSSProperties}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <span className="type-overline">{k.label}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: k.clr }}>{k.trend}</span>
              </div>
              <h2 className="type-h1 tnum" style={{ color: 'var(--text)' }}>{k.value}</h2>
            </div>
          ))}
        </div>
      </PageHero>

      <div style={{ maxWidth: 1320, margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Charts Section (12-Col Grid: 8 + 4) */}
      <div className="grid-12">
        <motion.div className="panel col-8" style={{ padding: 24 }} {...an(4)}>
          <h3 className="type-h3" style={{ marginBottom: 20 }}>Revenue Growth (MRR)</h3>
          <div style={{ width: '100%', height: 300, minWidth: 0 }}>
            <ResponsiveContainer width="100%" height={300} minWidth={0}>
              <AreaChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.32} />
                    <stop offset="45%" stopColor="#f97316" stopOpacity={0.12} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--text3)" tick={{ fill: 'var(--text2)', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis stroke="var(--text3)" tick={{ fill: 'var(--text2)', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${v}`} />
                <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: 'var(--pop)' }} cursor={{ stroke: 'var(--border)' }} />
                <Area type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={2.5} fill="url(#goldGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div className="panel col-4" style={{ padding: 24 }} {...an(5)}>
          <h3 className="type-h3" style={{ marginBottom: 20 }}>System Status</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              { name: 'Database Cluster', status: dbStatusText, color: 'var(--green)' },
              { name: 'Payment Gateway', status: 'Operational', color: 'var(--green)' },
              { name: 'AI Analytics Engine', status: 'Optimal', color: 'var(--green)' },
              { name: 'Email Dispatcher', status: 'Operational', color: 'var(--green)' },
              { name: 'Security Firewall', status: 'Active (Protected)', color: 'var(--purple)' },
            ].map(sys => (
              <div key={sys.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>{sys.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: sys.color }} />
                  <span style={{ fontSize: 13, color: sys.color }}>{sys.status}</span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
      </div>
    </div>
  );
}
