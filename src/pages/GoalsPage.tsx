import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { Target, Plus, Trash2, X, DollarSign, Lock, GripVertical } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { FinancialGoal } from '../utils/types';
import { Link } from 'react-router-dom';
import { formatCurrency } from '../utils/format';
import PageHero from '../components/PageHero';
import { pushToast } from '../utils/toast';

const COLORS = ['#f97316', '#cbd5e1', '#fb923c', '#94a3b8', '#ea580c', '#e2e8f0'];

export default function GoalsPage() {
  const { data, addGoal, updateGoal, deleteGoal } = useFinance();
  const fmt = (n: number) => formatCurrency(n, !!data.stealthMode);
  const goals = useMemo(() => data.financialGoals || [], [data.financialGoals]);
  const [customOrder, setCustomOrder] = useState<string[]>([]);
  const orderedGoals = useMemo(() => {
    if (customOrder.length === 0) return goals;
    const rank = new Map(customOrder.map((id, idx) => [id, idx]));
    return [...goals].sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
  }, [goals, customOrder]);
  const [currentTime] = useState(() => Date.now());

  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [addAmount, setAddAmount] = useState('');

  const createGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !target || !deadline) return;
    const goal: FinancialGoal = {
      id: 'goal_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      name: name.trim(),
      targetAmount: Number(target),
      currentAmount: 0,
      deadline,
      color: COLORS[goals.length % COLORS.length],
      createdAt: new Date().toISOString(),
    };
    addGoal(goal);
    pushToast('Goal Created', `${goal.name} added to priority roadmap.`);
    setShowModal(false);
    setName(''); setTarget(''); setDeadline('');
  };

  const contribute = (id: string) => {
    const amt = Number(addAmount);
    if (!amt || amt <= 0) return;
    const goal = goals.find(g => g.id === id);
    if (goal) {
      updateGoal(id, { currentAmount: goal.currentAmount + amt });
      pushToast('Contribution Logged', `Added ${fmt(amt)} toward ${goal.name}.`);
    }
    setAddingTo(null);
    setAddAmount('');
  };

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Full-Bleed Goals Hero */}
      <PageHero
        variant="obsidian"
        title="Financial Goals"
        subtitle="Calibrate dedicated savings targets, track monthly funding velocity, and visualize milestone readiness."
        actions={
          <button className="btn-primary" style={{ padding: '10px 20px', fontSize: 13 }} onClick={() => setShowModal(true)}>
            <Plus size={16} /> New Goal
          </button>
        }
      />

      {/* Goals Drag-Priority Stack (Drag Lift + Delete Collapse) */}
      {orderedGoals.length > 0 ? (
        <Reorder.Group
          axis="y"
          values={orderedGoals}
          onReorder={next => setCustomOrder(next.map(item => item.id))}
          style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <AnimatePresence initial={false}>
            {orderedGoals.map(g => {
              const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
              const daysLeft = Math.max(0, Math.ceil((new Date(g.deadline).getTime() - currentTime) / (1000 * 60 * 60 * 24)));
              const remaining = Math.max(0, g.targetAmount - g.currentAmount);
              const monthsLeft = Math.max(1, Math.ceil(daysLeft / 30));
              const monthlyNeeded = remaining > 0 ? Math.round(remaining / monthsLeft) : 0;

              return (
                <Reorder.Item
                  key={g.id}
                  value={g}
                  whileDrag={{
                    scale: 1.025,
                    zIndex: 30,
                    boxShadow: '0 28px 64px -12px rgba(2, 5, 16, 0.92), 0 8px 24px rgba(194, 65, 12, 0.28)',
                  }}
                  exit={{
                    opacity: 0,
                    height: 0,
                    scaleY: 0.85,
                    marginBottom: 0,
                    overflow: 'hidden',
                  }}
                  transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                  className="panel"
                  style={{ padding: 24, position: 'relative', transformOrigin: 'top', cursor: 'grab' }}
                >
                  {/* Delete button */}
                  <button
                    className="btn-ghost"
                    aria-label={`Delete goal ${g.name}`}
                    style={{ position: 'absolute', top: 16, right: 16, padding: 6, color: 'var(--text3)' }}
                    onClick={() => {
                      deleteGoal(g.id);
                      pushToast('Goal Deleted', `${g.name} folded from active roadmap.`, 'info');
                    }}
                  >
                    <Trash2 size={14} />
                  </button>

                  {/* Grip + Icon + Title */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                    <GripVertical size={18} color="var(--text3)" style={{ flexShrink: 0 }} />
                    <div style={{ width: 44, height: 44, borderRadius: 14, background: `${g.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Target size={22} color={g.color} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: 16, fontWeight: 600 }}>{g.name}</h3>
                      <p style={{ fontSize: 12, color: 'var(--text3)' }}>{daysLeft > 0 ? `${daysLeft} days remaining` : 'Deadline passed'}</p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="goal-progress-bar" style={{ marginBottom: 12 }}>
                    <div className="goal-progress-fill" style={{ width: `${pct}%`, background: g.color }} />
                  </div>

                  {/* Stats row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, color: 'var(--text2)', marginBottom: 16 }}>
                    <span className="type-amount">{fmt(g.currentAmount)} <span style={{ color: 'var(--text3)', fontWeight: 500 }}>of {fmt(g.targetAmount)}</span></span>
                    <span className="type-amount" style={{ fontWeight: 700, color: pct >= 100 ? 'var(--green)' : g.color }}>{pct}%</span>
                  </div>

                  {/* Monthly needed */}
                  {pct < 100 && monthlyNeeded > 0 && (
                    <div style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 16, padding: '8px 12px', background: 'var(--bg2)', borderRadius: 8 }}>
                      Save <strong className="type-amount" style={{ color: 'var(--text)' }}>{fmt(monthlyNeeded)}/month</strong> to reach your goal on time.
                    </div>
                  )}

                  {pct >= 100 ? (
                    <div style={{ padding: '10px 16px', borderRadius: 10, background: 'rgba(52,211,153,0.1)', color: 'var(--green)', fontWeight: 600, fontSize: 13, textAlign: 'center' }}>
                      Goal Achieved
                    </div>
                  ) : (
                    <>
                      {addingTo === g.id ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input type="number" placeholder="Amount" value={addAmount} onChange={e => setAddAmount(e.target.value)}
                            className="input" style={{ flex: 1, padding: '8px 12px', fontSize: 13 }} autoFocus />
                          <button className="btn-primary" style={{ padding: '8px 16px', fontSize: 12 }} onClick={() => contribute(g.id)}>Add</button>
                          <button className="btn-ghost" style={{ padding: '8px' }} onClick={() => { setAddingTo(null); setAddAmount(''); }}>
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <button className="btn-outline" style={{ width: '100%', fontSize: 13, padding: '10px 0' }} onClick={() => setAddingTo(g.id)}>
                          <DollarSign size={14} /> Log Contribution
                        </button>
                      )}
                    </>
                  )}
                </Reorder.Item>
              );
            })}
          </AnimatePresence>
        </Reorder.Group>
      ) : (
        <div className="panel" style={{ padding: '56px 32px', textAlign: 'center' }}>
          <Target size={44} color="var(--text3)" style={{ marginBottom: 16 }} />
          <p style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No financial goals yet</p>
          <p style={{ fontSize: 14, color: 'var(--text2)', marginBottom: 20 }}>Create your first goal to start tracking progress toward your financial milestones.</p>
          <button className="btn-primary" onClick={() => setShowModal(true)}><Plus size={16} /> Create Goal</button>
        </div>
      )}

      {/* Create goal modal */}
      <AnimatePresence>
        {showModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
            <motion.div className="panel" style={{ padding: 32, width: 420, position: 'relative' }}
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <button className="btn-ghost" style={{ position: 'absolute', top: 16, right: 16, padding: 8 }} onClick={() => setShowModal(false)}>
                <X size={20} />
              </button>
              {data.currentPlan === 'Basic' && goals.length >= 3 ? (
                <div style={{ textAlign: 'center', padding: '10px 0' }}>
                  <Lock size={36} color="var(--purple)" style={{ margin: '0 auto 16px' }} />
                  <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 10 }}>Goal Limit Reached</h2>
                  <p style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 24, lineHeight: 1.5 }}>
                    Free accounts are limited to tracking up to 3 financial goals simultaneously. Upgrade to Pro for unlimited goals, daily contribution logging, and budget health calculators.
                  </p>
                  <Link to="/premium" className="btn-primary" style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
                    Upgrade to Pro ⚡
                  </Link>
                </div>
              ) : (
                <>
                  <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 24 }}>Create Financial Goal</h2>
                  <form onSubmit={createGoal} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <label className="label">Goal Name</label>
                      <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="e.g., Emergency Fund" className="input" required />
                    </div>
                    <div>
                      <label className="label">Target Amount (₹)</label>
                      <input type="number" value={target} onChange={e => setTarget(e.target.value)} placeholder="100000" className="input" required min="1" />
                    </div>
                    <div>
                      <label className="label">Target Date</label>
                      <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} className="input" required />
                    </div>
                    <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: 8 }}>
                      <Target size={16} /> Create Goal
                    </button>
                  </form>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
