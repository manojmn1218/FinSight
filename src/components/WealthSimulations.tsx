import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrendingUp,
  BarChart3,
  Calendar,
  Target,
  Cpu
} from 'lucide-react';
import {
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import {
  api,
  type MonteCarloResponse,
  type RetirementResponse
} from '../services/api';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../utils/format';
import { FAST_CHART_ANIM, FAST_TOOLTIP_PROPS, CHART_TOOLTIP_STYLE } from '../utils/chartConfig';

interface WealthSimulationsProps {
  initialNetWorth?: number;
}

export default function WealthSimulations({ initialNetWorth }: WealthSimulationsProps = {}) {
  const { data } = useFinance();
  const fmt = (n: number) => formatCurrency(n, !!data.stealthMode);
  const [activeTab, setActiveTab] = useState<'monte_carlo' | 'retirement'>('monte_carlo');

  // Engine status
  const [engineStatus, setEngineStatus] = useState<{
    status: string;
    libraries?: { numpy: string; pandas: string; openpyxl: string };
  } | null>(null);

  useEffect(() => {
    api.getSimulationStatus()
      .then(res => setEngineStatus(res))
      .catch(() => setEngineStatus({ status: 'fallback' }));
  }, []);

  // ─── Monte Carlo State ───
  const defaultMcInitial = initialNetWorth && initialNetWorth > 0 ? Math.round(initialNetWorth) : 250000;
  const [mcInitial, setMcInitial] = useState(defaultMcInitial);
  const [mcMonthly, setMcMonthly] = useState(20000);
  const [mcYears, setMcYears] = useState(15);
  const [mcReturn, setMcReturn] = useState(12);
  const [mcVol, setMcVol] = useState(16);
  const [mcGoal, setMcGoal] = useState(10000000); // 1 Crore target
  const [mcLoading, setMcLoading] = useState(false);
  const [mcData, setMcData] = useState<MonteCarloResponse | null>(null);
  const [mcError, setMcError] = useState<string | null>(null);

  const executeMonteCarlo = useCallback(async (params: {
    initialInvestment: number;
    monthlyContribution: number;
    timeHorizonYears: number;
    expectedAnnualReturn: number;
    annualVolatility: number;
    numSimulations: number;
    targetGoal: number;
  }) => {
    setMcLoading(true);
    setMcError(null);
    try {
      const res = await api.runMonteCarloSimulation(params);
      setMcData(res);
    } catch (err: unknown) {
      setMcError(err instanceof Error ? err.message : 'Simulation failed to compute.');
    } finally {
      setMcLoading(false);
    }
  }, []);

  const runMonteCarlo = () =>
    executeMonteCarlo({
      initialInvestment: Number(mcInitial),
      monthlyContribution: Number(mcMonthly),
      timeHorizonYears: Number(mcYears),
      expectedAnnualReturn: Number(mcReturn) / 100,
      annualVolatility: Number(mcVol) / 100,
      numSimulations: 500,
      targetGoal: Number(mcGoal),
    });

  const initialMcRef = useRef({
    initialInvestment: Number(defaultMcInitial),
    monthlyContribution: 20000,
    timeHorizonYears: 15,
    expectedAnnualReturn: 0.12,
    annualVolatility: 0.16,
    numSimulations: 500,
    targetGoal: 10000000,
  });

  // Run initial simulation on load
  useEffect(() => {
    void executeMonteCarlo(initialMcRef.current);
  }, [executeMonteCarlo]);

  // ─── Retirement State ───
  const [retCurAge, setRetCurAge] = useState(28);
  const [retAge, setRetAge] = useState(58);
  const retLifeExp = 85;
  const [retSavings, setRetSavings] = useState(500000);
  const [retMonthlySavings, setRetMonthlySavings] = useState(25000);
  const [retMonthlyExp, setRetMonthlyExp] = useState(40000);
  const [retInflation, setRetInflation] = useState(6);
  const retReturnPre = 11;
  const retReturnPost = 8;
  const [retLoading, setRetLoading] = useState(false);
  const [retData, setRetData] = useState<RetirementResponse | null>(null);
  const [retError, setRetError] = useState<string | null>(null);

  const executeRetirement = useCallback(async (params: {
    currentAge: number;
    retirementAge: number;
    lifeExpectancy: number;
    currentSavings: number;
    monthlySavings: number;
    currentMonthlyExpenses: number;
    preRetirementReturn: number;
    postRetirementReturn: number;
    inflationRate: number;
    safeWithdrawalRate: number;
  }) => {
    setRetLoading(true);
    setRetError(null);
    try {
      const res = await api.calculateRetirementProjection(params);
      setRetData(res);
    } catch (err: unknown) {
      setRetError(err instanceof Error ? err.message : 'Retirement calculation failed.');
    } finally {
      setRetLoading(false);
    }
  }, []);

  const runRetirement = () =>
    executeRetirement({
      currentAge: Number(retCurAge),
      retirementAge: Number(retAge),
      lifeExpectancy: Number(retLifeExp),
      currentSavings: Number(retSavings),
      monthlySavings: Number(retMonthlySavings),
      currentMonthlyExpenses: Number(retMonthlyExp),
      preRetirementReturn: Number(retReturnPre) / 100,
      postRetirementReturn: Number(retReturnPost) / 100,
      inflationRate: Number(retInflation) / 100,
      safeWithdrawalRate: 0.04,
    });

  const initialRetRef = useRef({
    currentAge: 28,
    retirementAge: 58,
    lifeExpectancy: 85,
    currentSavings: 500000,
    monthlySavings: 25000,
    currentMonthlyExpenses: 40000,
    preRetirementReturn: 0.11,
    postRetirementReturn: 0.08,
    inflationRate: 0.06,
    safeWithdrawalRate: 0.04,
  });

  useEffect(() => {
    void executeRetirement(initialRetRef.current);
  }, [executeRetirement]);

  return (
    <div style={{ marginTop: 32 }}>
      {/* Header & Python Engine Status Pill */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'var(--pop)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
              }}
            >
              <Cpu size={18} />
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 750, margin: 0, letterSpacing: '-0.4px', color: 'var(--text)' }}>
              Quantitative Wealth Forecasting
            </h2>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text2)', margin: 0 }}>
            Stochastic multi-path simulation and actuarial retirement models calibrated to your current portfolio.
          </p>
        </div>

        {/* Engine status pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 14px',
            borderRadius: 999,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            fontSize: 12,
            fontWeight: 600,
            boxShadow: 'var(--shadow)',
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: engineStatus?.status === 'healthy' || engineStatus?.status === 'ok' ? 'var(--green)' : '#f59e0b',
              boxShadow: `0 0 8px ${engineStatus?.status === 'healthy' || engineStatus?.status === 'ok' ? 'var(--green)' : '#f59e0b'}`,
            }}
          />
          <span style={{ color: 'var(--text)' }}>
            {engineStatus?.status === 'healthy' || engineStatus?.status === 'ok'
              ? `NumPy ${engineStatus?.libraries?.numpy || '2.5'} / Pandas ${engineStatus?.libraries?.pandas || '3.1'}`
              : 'Mathematical Engine'}
          </span>
          <span
            style={{
              padding: '2px 6px',
              borderRadius: 6,
              background: engineStatus?.status === 'healthy' || engineStatus?.status === 'ok' ? 'rgba(52, 211, 153, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              color: engineStatus?.status === 'healthy' || engineStatus?.status === 'ok' ? '#10b981' : '#f59e0b',
              fontSize: 10.5,
              fontWeight: 700,
            }}
          >
            {engineStatus?.status === 'healthy' || engineStatus?.status === 'ok' ? 'ONLINE' : 'STANDALONE'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-container" style={{ marginBottom: 20 }}>
        <button
          className={`tab-btn ${activeTab === 'monte_carlo' ? 'active' : ''}`}
          onClick={() => setActiveTab('monte_carlo')}
        >
          <BarChart3 size={16} className="tab-icon" />
          <span>Monte Carlo Wealth Forecast</span>
          <span className="tab-badge">500 Paths</span>
        </button>

        <button
          className={`tab-btn ${activeTab === 'retirement' ? 'active' : ''}`}
          onClick={() => setActiveTab('retirement')}
        >
          <Target size={16} className="tab-icon" />
          <span>Retirement &amp; FIRE Projection</span>
          <span className="tab-badge">Inflation-Indexed</span>
        </button>
      </div>

      {/* TAB 1: MONTE CARLO SIMULATOR */}
      {activeTab === 'monte_carlo' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Controls Panel */}
          <div className="panel" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <TrendingUp size={18} color="var(--pop)" />
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                Simulation Parameters (Geometric Brownian Motion)
              </h3>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 16,
                marginBottom: 20,
              }}
            >
              <div>
                <label className="label">Starting Portfolio (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={mcInitial}
                  onChange={e => setMcInitial(Number(e.target.value))}
                  step={25000}
                />
              </div>

              <div>
                <label className="label">Monthly Contribution (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={mcMonthly}
                  onChange={e => setMcMonthly(Number(e.target.value))}
                  step={5000}
                />
              </div>

              <div>
                <label className="label">Time Horizon (Years)</label>
                <input
                  type="number"
                  className="input"
                  value={mcYears}
                  onChange={e => setMcYears(Number(e.target.value))}
                  min={1}
                  max={40}
                />
              </div>

              <div>
                <label className="label">Expected Annual Return (%)</label>
                <input
                  type="number"
                  className="input"
                  value={mcReturn}
                  onChange={e => setMcReturn(Number(e.target.value))}
                  step={0.5}
                />
              </div>

              <div>
                <label className="label">Volatility / StdDev (%)</label>
                <input
                  type="number"
                  className="input"
                  value={mcVol}
                  onChange={e => setMcVol(Number(e.target.value))}
                  step={1}
                />
              </div>

              <div>
                <label className="label">Target Wealth Goal (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={mcGoal}
                  onChange={e => setMcGoal(Number(e.target.value))}
                  step={500000}
                />
              </div>
            </div>

            <button
              onClick={runMonteCarlo}
              disabled={mcLoading}
              className="btn-primary"
              style={{ width: '100%', maxWidth: 280 }}
            >
              {mcLoading ? (
                <>Simulating 500 Stochastic Paths...</>
              ) : (
                <>
                  <TrendingUp size={16} /> Run Simulation
                </>
              )}
            </button>
          </div>

          {mcError && (
            <div style={{ padding: 16, borderRadius: 12, background: 'rgba(220,38,38,0.08)', color: 'var(--red)', border: '1px solid rgba(220,38,38,0.2)' }}>
              {mcError}
            </div>
          )}

          {/* Key Metric Highlights */}
          {mcData && (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 16,
                }}
              >
                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Median Projected Wealth (P50)
                  </div>
                  <div className="type-metric" style={{ color: 'var(--pop)' }}>
                    {fmt(mcData.summary.medianFinalWealth)}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>
                    Compounded Gain: <strong className="type-amount" style={{ color: 'var(--green)' }}>+{fmt(mcData.summary.expectedGainMedian)}</strong>
                  </div>
                </div>

                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Probability of Hitting Goal
                  </div>
                  <div className="type-metric" style={{ color: mcData.summary.probabilityOfSuccessPct >= 70 ? 'var(--green)' : 'var(--amber)' }}>
                    {mcData.summary.probabilityOfSuccessPct}%
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>
                    Target: <span className="type-amount">{fmt(mcData.summary.targetGoal || 0)}</span>
                  </div>
                </div>

                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Bear Market Protection (P10)
                  </div>
                  <div className="type-metric" style={{ color: 'var(--text)' }}>
                    {fmt(mcData.summary.bearMarketP10)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>
                    Conservative 10th percentile outcome
                  </div>
                </div>

                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Bull Market Upside (P90)
                  </div>
                  <div className="type-metric" style={{ color: 'var(--text)' }}>
                    {fmt(mcData.summary.bullMarketP90)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>
                    Top decile economic expansion
                  </div>
                </div>
              </div>

              {/* Fan Chart */}
              <div className="panel" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                      Stochastic Wealth Trajectory Bands
                    </h3>
                    <p style={{ fontSize: 12, color: 'var(--text2)', margin: '4px 0 0' }}>
                      P90 (Optimistic), P50 (Median Expected), P10 (Pessimistic) vs. Contributed Principal
                    </p>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                    Simulated across {mcData.summary.simulationRuns} market cycles
                  </span>
                </div>

                <div style={{ width: '100%', height: 360, minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height={360} minWidth={0} debounce={16}>
                    <AreaChart data={mcData.trajectory} margin={{ top: 10, right: 20, left: 20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="p90Grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#ff6b35" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#ff6b35" stopOpacity={0.0} />
                        </linearGradient>
                        <linearGradient id="p50Grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#15803d" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#15803d" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis
                        dataKey="year"
                        stroke="var(--text3)"
                        fontSize={12}
                        tickFormatter={val => `Yr ${val}`}
                      />
                      <YAxis
                        stroke="var(--text3)"
                        fontSize={12}
                        tickFormatter={val => data.stealthMode ? '••' : `₹${(val / 100000).toFixed(0)}L`}
                      />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        {...FAST_TOOLTIP_PROPS}
                        formatter={(val: unknown) => [fmt(Number(val ?? 0)), '']}
                        labelFormatter={label => `Year ${label}`}
                      />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                      <Area
                        type="monotone"
                        dataKey="p90"
                        name="Bull Market (P90)"
                        stroke="#ff6b35"
                        fill="url(#p90Grad)"
                        strokeWidth={2}
                        {...FAST_CHART_ANIM}
                      />
                      <Area
                        type="monotone"
                        dataKey="p50"
                        name="Median Path (P50)"
                        stroke="#15803d"
                        fill="url(#p50Grad)"
                        strokeWidth={2.5}
                        {...FAST_CHART_ANIM}
                      />
                      <Line
                        type="monotone"
                        dataKey="p10"
                        name="Bear Market (P10)"
                        stroke="#b45309"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={false}
                        {...FAST_CHART_ANIM}
                      />
                      <Line
                        type="monotone"
                        dataKey="contributed"
                        name="Capital Contributed"
                        stroke="var(--text3)"
                        strokeWidth={1.5}
                        dot={false}
                        {...FAST_CHART_ANIM}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: INFLATION-ADJUSTED RETIREMENT ENGINE */}
      {activeTab === 'retirement' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Controls */}
          <div className="panel" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Target size={18} color="var(--pop)" />
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                Retirement Profile &amp; Inflation Parameters
              </h3>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 16,
                marginBottom: 20,
              }}
            >
              <div>
                <label className="label">Current Age</label>
                <input
                  type="number"
                  className="input"
                  value={retCurAge}
                  onChange={e => setRetCurAge(Number(e.target.value))}
                  min={18}
                  max={75}
                />
              </div>

              <div>
                <label className="label">Retirement Target Age</label>
                <input
                  type="number"
                  className="input"
                  value={retAge}
                  onChange={e => setRetAge(Number(e.target.value))}
                  min={retCurAge + 1}
                  max={85}
                />
              </div>

              <div>
                <label className="label">Current Savings / Corpus (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={retSavings}
                  onChange={e => setRetSavings(Number(e.target.value))}
                  step={50000}
                />
              </div>

              <div>
                <label className="label">Monthly Savings / SIP (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={retMonthlySavings}
                  onChange={e => setRetMonthlySavings(Number(e.target.value))}
                  step={5000}
                />
              </div>

              <div>
                <label className="label">Current Monthly Expenses (₹)</label>
                <input
                  type="number"
                  className="input"
                  value={retMonthlyExp}
                  onChange={e => setRetMonthlyExp(Number(e.target.value))}
                  step={5000}
                />
              </div>

              <div>
                <label className="label">Annual Inflation Rate (%)</label>
                <input
                  type="number"
                  className="input"
                  value={retInflation}
                  onChange={e => setRetInflation(Number(e.target.value))}
                  step={0.5}
                />
              </div>
            </div>

            <button
              onClick={runRetirement}
              disabled={retLoading}
              className="btn-primary"
              style={{ width: '100%', maxWidth: 280 }}
            >
              {retLoading ? (
                <>Calculating Actuarial Projections...</>
              ) : (
                <>
                  <Calendar size={16} /> Calculate Retirement Plan
                </>
              )}
            </button>
          </div>

          {retError && (
            <div style={{ padding: 16, borderRadius: 12, background: 'rgba(220,38,38,0.08)', color: 'var(--red)', border: '1px solid rgba(220,38,38,0.2)' }}>
              {retError}
            </div>
          )}

          {retData && (
            <>
              {/* Highlight Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 16,
                }}
              >
                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    FIRE Readiness Score
                  </div>
                  <div className="type-metric" style={{ color: retData.summary.fireReadinessScore >= 90 ? 'var(--green)' : 'var(--pop)' }}>
                    {retData.summary.fireReadinessScore}%
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 4 }}>
                    Status: <strong style={{ color: retData.summary.isFullyFunded ? 'var(--green)' : 'var(--amber)' }}>
                      {retData.summary.isFullyFunded ? 'Fully Funded' : 'Action Needed'}
                    </strong>
                  </div>
                </div>

                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Target Corpus Needed (at age {retData.summary.retirementAge})
                  </div>
                  <div className="type-metric" style={{ color: 'var(--text)' }}>
                    {fmt(retData.summary.targetCorpusNeeded)}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>
                    Future Cost of Living: <span className="type-amount">{fmt(retData.summary.futureMonthlyExpenseAtRetirement)}</span>/mo
                  </div>
                </div>

                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Projected Corpus at Retirement
                  </div>
                  <div className="type-metric" style={{ color: 'var(--pop)' }}>
                    {fmt(retData.summary.projectedCorpusAtRetirement)}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>
                    Surplus / Gap: <strong className="type-amount" style={{ color: retData.summary.surplusOrShortfall >= 0 ? 'var(--green)' : 'var(--red)' }}>
                      {retData.summary.surplusOrShortfall >= 0 ? '+' : ''}{fmt(retData.summary.surplusOrShortfall)}
                    </strong>
                  </div>
                </div>

                <div className="panel" style={{ padding: '18px 20px' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', marginBottom: 6 }}>
                    Recommended Monthly Savings
                  </div>
                  <div className="type-metric" style={{ color: 'var(--text)' }}>
                    {fmt(retData.summary.recommendedMonthlySavings)}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 4 }}>
                    Current SIP: <span className="type-amount">{fmt(retData.summary.currentMonthlySavings)}</span>/mo
                  </div>
                </div>
              </div>

              {/* Schedule Table */}
              <div className="panel" style={{ padding: '24px' }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>
                  Accumulation &amp; Decumulation Cashflow Schedule (Selected Ages)
                </h3>

                <div style={{ overflowX: 'auto' }}>
                  <table className="summary-table">
                    <thead>
                      <tr>
                        <th>Age</th>
                        <th>Phase</th>
                        <th>Annual Living Expense</th>
                        <th>Annual Contribution</th>
                        <th>Annual Withdrawal</th>
                        <th>Year-End Corpus</th>
                      </tr>
                    </thead>
                    <tbody>
                      {retData.schedule
                        .filter((_, idx) => idx % 5 === 0 || idx === retData.schedule.length - 1)
                        .map(row => (
                          <tr key={row.age}>
                            <td className="type-amount" style={{ fontWeight: 700 }}>{row.age}</td>
                            <td>
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  background: row.isRetired ? 'rgba(234,88,12,0.1)' : 'rgba(21,128,61,0.1)',
                                  color: row.isRetired ? 'var(--pop)' : 'var(--green)',
                                }}
                              >
                                {row.isRetired ? 'Decumulation' : 'Accumulation'}
                              </span>
                            </td>
                            <td className="type-amount">{fmt(row.annualLivingExpense)}</td>
                            <td className="type-amount">{row.annualContribution > 0 ? `+${fmt(row.annualContribution)}` : '—'}</td>
                            <td className="type-amount">{row.annualWithdrawal > 0 ? `-${fmt(row.annualWithdrawal)}` : '—'}</td>
                            <td className="type-amount" style={{ fontWeight: 700, color: row.portfolioValue > 0 ? 'var(--text)' : 'var(--red)' }}>
                              {fmt(row.portfolioValue)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
