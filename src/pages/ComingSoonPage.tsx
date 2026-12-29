import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import FinancialCore3D from '../components/3d/FinancialCore3D';
import { useFinance } from '../context/FinanceContext';

export default function ComingSoonPage() {
  const nav = useNavigate();
  const { data } = useFinance();

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '72vh', padding: '32px 0', maxWidth: 1120, margin: '0 auto', width: '100%' }}>
      <div className="swiss-hero-stage" style={{ width: '100%' }}>
        <div className="swiss-hero-type-layer">
          <h1 className="type-editorial-display" style={{ color: 'var(--text)' }}>
            Module in active{' '}
            <span style={{ color: 'var(--text3)' }}>engineering review.</span>
          </h1>
          <p className="type-lead" style={{ maxWidth: 440 }}>
            This workspace module is undergoing final validation and will open in an upcoming FinSight release.
          </p>
          <div style={{ paddingTop: 8 }}>
            <button onClick={() => nav(-1)} className="btn-primary" style={{ padding: '12px 26px', fontSize: 14 }}>
              <ArrowLeft size={16} /> Go Back
            </button>
          </div>
        </div>

        <div className="swiss-hero-object-layer" style={{ height: 280 }}>
          <FinancialCore3D healthScore={data.monthlyIncome > 0 ? 60 : 40} savingsRate={data.savingsPercent || 20} />
        </div>
      </div>
    </div>
  );
}
