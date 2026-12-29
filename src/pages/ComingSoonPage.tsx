import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import FinancialCore3D from '../components/3d/FinancialCore3D';
import { useFinance } from '../context/FinanceContext';

export default function ComingSoonPage() {
  const nav = useNavigate();
  const { data } = useFinance();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '76vh', textAlign: 'center', padding: 24, position: 'relative' }}>
      <div className="glass-layer-3" style={{ padding: '48px 32px', maxWidth: 520, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ width: 200, height: 200, marginBottom: 16 }}>
          <FinancialCore3D healthScore={data.monthlyIncome > 0 ? 60 : 40} savingsRate={data.savingsPercent || 20} />
        </div>
        <h1 className="type-h1" style={{ marginBottom: 8 }}>Features in active development</h1>
        <p className="type-lead" style={{ maxWidth: 440, marginBottom: 32 }}>
          This module is currently under engineering review and will open in an upcoming FinSight release.
        </p>
        <button onClick={() => nav(-1)} className="btn-primary" style={{ padding: '12px 28px', fontSize: 14 }}>
          <ArrowLeft size={16} /> Go Back
        </button>
      </div>
    </div>
  );
}
