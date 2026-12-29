import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import FinancialCore3D from '../components/3d/FinancialCore3D';

export default function ComingSoonPage() {
  const nav = useNavigate();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '76vh', textAlign: 'center', padding: 24, position: 'relative' }}>
      <div className="glass-layer-3 panel-glow" style={{ padding: '48px 32px', maxWidth: 520, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4 }} style={{ width: 200, height: 200, marginBottom: 16 }}>
          <FinancialCore3D healthScore={85} savingsRate={35} />
        </motion.div>
        <h1 className="type-display" style={{ marginBottom: 8 }}>Coming Soon</h1>
        <p className="type-lead" style={{ maxWidth: 440, marginBottom: 32 }}>
          These premium capabilities are currently in active engineering. Check back for upcoming releases.
        </p>
        <button onClick={() => nav(-1)} className="btn-primary" style={{ padding: '12px 28px', fontSize: 14 }}>
          <ArrowLeft size={16} /> Go Back
        </button>
      </div>
    </div>
  );
}
