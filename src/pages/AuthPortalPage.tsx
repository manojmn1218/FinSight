import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { GoogleLogin } from '@react-oauth/google';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  AlertCircle,
  Info,
  Check,
  X as XIcon,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import OtpModal from '../components/OtpModal';
import FinSightLogo from '../components/FinSightLogo';
import ProgressButton from '../components/motion/ProgressButton';
import SkeletonHandoff from '../components/motion/SkeletonHandoff';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

/** Atmospheric mountain ridge vector artwork matching the moody dark overlay card. */
function MountainBackdrop() {
  return (
    <svg
      className="auth-ridge-art"
      viewBox="0 0 560 720"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="authSkyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b232e" />
          <stop offset="45%" stopColor="#131922" />
          <stop offset="100%" stopColor="#0a0d12" />
        </linearGradient>
        <linearGradient id="authMistGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.24" />
          <stop offset="55%" stopColor="#94a3b8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0b0f16" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="authHorizonGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.16" />
          <stop offset="55%" stopColor="#64748b" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#0b0f16" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="560" height="720" fill="url(#authSkyGrad)" />
      <ellipse cx="320" cy="210" rx="340" ry="180" fill="url(#authHorizonGlow)" />

      {/* Distant misty mountain range */}
      <path
        d="M-20 350 L60 278 L128 308 L215 225 L292 268 L368 205 L446 258 L520 220 L580 264 L580 720 L-20 720 Z"
        fill="#1e2733"
      />

      {/* Mid-ground rocky peaks */}
      <path
        d="M-20 430 L52 365 L140 398 L236 312 L322 368 L412 298 L496 356 L580 330 L580 720 L-20 720 Z"
        fill="#151b24"
      />

      {/* Atmospheric fog band */}
      <rect x="0" y="290" width="560" height="190" fill="url(#authMistGrad)" />

      {/* Foreground dark granite slope & warm scree highlights */}
      <path
        d="M-20 535 L85 470 L175 512 L278 446 L385 504 L478 455 L580 492 L580 720 L-20 720 Z"
        fill="#0d1118"
      />
      <path
        d="M-20 620 L110 568 L220 605 L340 554 L460 598 L580 565 L580 720 L-20 720 Z"
        fill="#090c11"
      />
      <path
        d="M0 572 Q155 548 280 590 T560 578"
        fill="none"
        stroke="rgba(249, 115, 22, 0.22)"
        strokeWidth="1.5"
      />
    </svg>
  );
}

interface AuthPortalPageProps {
  defaultMode?: 'login' | 'signup';
}

export default function AuthPortalPage({ defaultMode }: AuthPortalPageProps) {
  const location = useLocation();
  const nav = useNavigate();
  const {
    loginWithPassword,
    registerUser,
    loginWithGoogle,
    verifyOtpAndLogin,
    resendOtp,
    isAuthenticated,
    data,
    isLoading,
    logoutUser,
  } = useFinance();

  const resolvedMode: 'login' | 'signup' =
    location.pathname.startsWith('/signup')
      ? 'signup'
      : location.pathname.startsWith('/login')
        ? 'login'
        : defaultMode || 'login';

  const [mode, setMode] = useState<'login' | 'signup'>(resolvedMode);

  useEffect(() => {
    setMode(resolvedMode);
  }, [resolvedMode]);

  const switchMode = (nextMode: 'login' | 'signup') => {
    setLoginError('');
    setSignupError('');
    setInfoMsg('');
    setMode(nextMode);
    const targetPath = nextMode === 'signup' ? '/signup' : '/login';
    if (location.pathname !== targetPath) {
      nav(targetPath, { replace: false });
    }
  };

  // --- Shared Auth States ---
  const [infoMsg, setInfoMsg] = useState('');
  const [otpState, setOtpState] = useState<{
    isOpen: boolean;
    email: string;
    purpose: 'login' | 'signup' | 'google_auth';
    otpPreview?: string;
    redirectTarget: 'dashboard' | 'onboarding' | 'auto';
  }>({
    isOpen: false,
    email: '',
    purpose: 'login',
    otpPreview: '',
    redirectTarget: 'auto',
  });

  // --- Login Form State ---
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // --- Signup Form State ---
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [signupError, setSignupError] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);

  // Lock page-level vertical scrolling on desktop viewport (100svh centered card)
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, []);

  const hasGoogleClientId = Boolean(
    import.meta.env.VITE_GOOGLE_CLIENT_ID &&
    import.meta.env.VITE_GOOGLE_CLIENT_ID !== 'FINSIGHT_PLACEHOLDER_CLIENT_ID'
  );

  const navigateAfterAuth = (authEmail: string, isAdmin?: boolean, target: 'dashboard' | 'onboarding' | 'auto' = 'auto') => {
    const adminEmail = (import.meta.env.VITE_ADMIN_EMAIL || 'finsight27@gmail.com').toLowerCase();
    if (isAdmin || authEmail.toLowerCase() === adminEmail) {
      nav('/admin');
      return;
    }
    if (target === 'onboarding') {
      nav('/onboarding');
      return;
    }
    nav('/dashboard');
  };

  // Password validation checklist for Sign Up
  const passwordChecks = useMemo(
    () => [
      { label: '8+ chars', pass: signupPassword.length >= 8 },
      { label: 'Uppercase', pass: /[A-Z]/.test(signupPassword) },
      { label: 'Number', pass: /[0-9]/.test(signupPassword) },
      { label: 'Symbol', pass: /[^A-Za-z0-9]/.test(signupPassword) },
    ],
    [signupPassword]
  );
  const allPass = passwordChecks.every(c => c.pass);

  // --- Handlers ---
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setInfoMsg('');

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setLoginError('Please enter your email address.');
      return;
    }
    if (!loginPassword) {
      setLoginError('Please enter your password.');
      return;
    }

    setLoginLoading(true);
    const result = await loginWithPassword(cleanEmail, loginPassword, rememberMe);
    setLoginLoading(false);

    if (result.success) {
      if (result.requiresOtp) {
        setOtpState({
          isOpen: true,
          email: result.email || cleanEmail,
          purpose: 'login',
          otpPreview: result.otpPreview,
          redirectTarget: 'dashboard',
        });
        return;
      }
      navigateAfterAuth(cleanEmail, result.isAdmin, 'dashboard');
    } else {
      setLoginError(result.error || 'Invalid credentials. Access denied.');
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError('');
    setInfoMsg('');

    const cleanName = signupName.trim();
    const cleanEmail = signupEmail.trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) {
      setSignupError('Please enter your full name (minimum 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setSignupError('Please enter a valid email address.');
      return;
    }
    if (!ageConfirmed) {
      setSignupError('Under COPPA, confirm you are 18+ (or 13+ with parental consent).');
      return;
    }
    if (!allPass) {
      setSignupError('Password requires 8+ characters with uppercase, number, and symbol.');
      return;
    }

    setSignupLoading(true);
    const result = await registerUser(cleanEmail, signupPassword, cleanName);
    setSignupLoading(false);

    if (result.success) {
      if (result.requiresOtp) {
        setOtpState({
          isOpen: true,
          email: result.email || cleanEmail,
          purpose: 'signup',
          otpPreview: result.otpPreview,
          redirectTarget: 'onboarding',
        });
        return;
      }
      navigateAfterAuth(cleanEmail, result.isAdmin, 'onboarding');
    } else {
      setSignupError(result.error || 'Registration failed.');
    }
  };

  const handleGoogleSuccess = async (response: { credential?: string }) => {
    if (!response.credential) return;
    setLoginError('');
    setSignupError('');
    setInfoMsg('');

    if (mode === 'login') setLoginLoading(true);
    else setSignupLoading(true);

    const result = await loginWithGoogle(response.credential, rememberMe);

    setLoginLoading(false);
    setSignupLoading(false);

    if (result.success) {
      if (result.requiresOtp) {
        setOtpState({
          isOpen: true,
          email: result.email || loginEmail || signupEmail || 'Google Account',
          purpose: 'google_auth',
          otpPreview: result.otpPreview,
          redirectTarget: mode === 'signup' ? 'onboarding' : 'dashboard',
        });
        return;
      }
      navigateAfterAuth(result.email || '', result.isAdmin, 'auto');
    } else {
      const msg = result.error || 'Google authentication failed.';
      if (mode === 'login') setLoginError(msg);
      else setSignupError(msg);
    }
  };

  const handleCustomGoogleClick = () => {
    setInfoMsg(
      'Google OAuth is integrated. Add VITE_GOOGLE_CLIENT_ID in .env to launch one-click Google sign-in.'
    );
  };

  const handleVerifyOtp = async (code: string) => {
    const res = await verifyOtpAndLogin(otpState.email, code, otpState.purpose, rememberMe);
    if (res.success) {
      setOtpState(prev => ({ ...prev, isOpen: false }));
      navigateAfterAuth(otpState.email, res.isAdmin, otpState.redirectTarget);
      return { success: true };
    }
    return { success: false, error: res.error };
  };

  const handleResendOtp = async () => {
    return resendOtp(otpState.email, otpState.purpose);
  };

  if (isLoading) {
    return <SkeletonHandoff variant="workspace" />;
  }

  if (isAuthenticated) {
    return (
      <div className="auth-stage">
        <div className="ambient-stage" aria-hidden="true">
          <div className="ambient-grid-overlay" />
        </div>
        <motion.div
          className="glass-layer-3"
          style={{
            width: '100%',
            maxWidth: 440,
            padding: '40px 32px',
            textAlign: 'center',
            zIndex: 2,
          }}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
            <Link to="/dashboard" aria-label="Go to Dashboard">
              <FinSightLogo size={54} className="app-logo auth-blend" style={{ cursor: 'pointer' }} />
            </Link>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Active Session Found</h2>
          <p style={{ fontSize: 14, color: 'var(--text2)', marginBottom: 24, lineHeight: 1.5 }}>
            You are signed in as <strong style={{ color: 'var(--text)' }}>{data.userEmail || 'Active User'}</strong>.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%', padding: '12px', fontSize: 14 }}
              onClick={() => nav(data.isAdmin ? '/admin' : '/dashboard')}
            >
              Continue to Dashboard
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{
                width: '100%',
                padding: '12px',
                fontSize: 14,
                borderColor: 'rgba(239, 68, 68, 0.4)',
                color: '#f87171',
              }}
              onClick={() => logoutUser()}
            >
              Sign out &amp; Log in as different user
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const isSignup = mode === 'signup';

  return (
    <div className="auth-stage">
      {/* Subtle Architectural Stage Backdrop */}
      <div className="ambient-stage" aria-hidden="true">
        <div className="ambient-grid-overlay" />
      </div>

      {/* Centered Wrapper (Zero Vertical Scroll on Desktop) */}
      <motion.div
        className="auth-frame-shell"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Minimal Brand Anchor Above Card */}
        <header className="auth-top-brand">
          <Link to="/login" className="auth-brand-link">
            <FinSightLogo size={30} className="app-logo auth-blend" />
            <span className="auth-brand-name">FinSight</span>
          </Link>

          {/* Compact Mobile Mode Switcher (visible only <= 860px) */}
          <div className="auth-mobile-tabs" role="tablist" aria-label="Authentication Mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              onClick={() => switchMode('login')}
              className={`auth-mobile-tab${!isSignup ? ' active' : ''}`}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              onClick={() => switchMode('signup')}
              className={`auth-mobile-tab${isSignup ? ' active' : ''}`}
            >
              Sign Up
            </button>
          </div>
        </header>

        {/* ════════════════════════════════════════════════════ */}
        {/* FLOATING DUAL SLIDING-OVERLAY AUTH CARD             */}
        {/* ════════════════════════════════════════════════════ */}
        <div className={`auth-sliding-card${isSignup ? ' is-signup' : ''}`}>
          {/* ─── LEFT HALF: LOGIN FORM ─── */}
          <section
            aria-label="Sign in"
            aria-hidden={isSignup}
            className={`auth-form-pane auth-login-pane${!isSignup ? ' is-active' : ' is-inactive'}`}
          >
            <div className="auth-form-inner">
              <h1 className="auth-heading">Login</h1>

              {/* Single Clean OAuth Pill / Circle Row */}
              <div className="auth-social-row">
                {hasGoogleClientId ? (
                  <GoogleLogin
                    onSuccess={handleGoogleSuccess}
                    onError={() => setLoginError('Google sign-in was cancelled or failed.')}
                    theme="outline"
                    shape="pill"
                    text="continue_with"
                    width="300"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handleCustomGoogleClick}
                    className="auth-google-pill"
                    aria-label="Continue with Google"
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>
                )}
              </div>

              <div className="auth-divider">
                <span>Or use your email address</span>
              </div>

              {infoMsg && !isSignup && (
                <div className="auth-notice auth-notice--info">
                  <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{infoMsg}</span>
                </div>
              )}

              {loginError && (
                <div className="auth-notice auth-notice--error" role="alert">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="auth-form-stack">
                <div className="auth-field-wrap">
                  <label htmlFor="auth-login-email" className="sr-only">
                    Email address
                  </label>
                  <Mail size={15} className="auth-field-icon" aria-hidden="true" />
                  <input
                    id="auth-login-email"
                    type="email"
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    placeholder="Email"
                    autoComplete="email"
                    required
                    tabIndex={isSignup ? -1 : 0}
                    className="auth-pill-input"
                  />
                </div>

                <div className="auth-field-wrap">
                  <label htmlFor="auth-login-password" className="sr-only">
                    Password
                  </label>
                  <Lock size={15} className="auth-field-icon" aria-hidden="true" />
                  <input
                    id="auth-login-password"
                    type={showLoginPw ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={e => setLoginPassword(e.target.value)}
                    placeholder="Password"
                    autoComplete="current-password"
                    required
                    tabIndex={isSignup ? -1 : 0}
                    className="auth-pill-input auth-pill-input--pw"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw(s => !s)}
                    aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                    tabIndex={isSignup ? -1 : 0}
                    className="auth-pw-toggle"
                  >
                    {showLoginPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>

                <div className="auth-login-meta">
                  <label className="auth-remember-toggle">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={e => setRememberMe(e.target.checked)}
                      tabIndex={isSignup ? -1 : 0}
                    />
                    <span>Remember 30d</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    tabIndex={isSignup ? -1 : 0}
                    className="auth-forgot-link"
                  >
                    Forgot password?
                  </Link>
                </div>

                <ProgressButton
                  type="submit"
                  loading={loginLoading}
                  idleLabel="LOGIN"
                  loadingLabel="LOGGING IN…"
                  className="btn-primary auth-solid-cta"
                />

                <div className="auth-legal-foot">
                  <Link to="/legal" tabIndex={isSignup ? -1 : 0}>Terms</Link>
                  <Link to="/legal#privacy" tabIndex={isSignup ? -1 : 0}>Privacy</Link>
                  <Link to="/legal#dmca" tabIndex={isSignup ? -1 : 0}>DMCA</Link>
                </div>
              </form>
            </div>
          </section>

          {/* ─── RIGHT HALF: SIGN UP FORM ─── */}
          <section
            aria-label="Sign up"
            aria-hidden={!isSignup}
            className={`auth-form-pane auth-signup-pane${isSignup ? ' is-active' : ' is-inactive'}`}
          >
            <div className="auth-form-inner">
              <h1 className="auth-heading">Sign Up</h1>

              <div className="auth-social-row">
                {hasGoogleClientId ? (
                  <GoogleLogin
                    onSuccess={handleGoogleSuccess}
                    onError={() => setSignupError('Google sign-up was cancelled or failed.')}
                    theme="outline"
                    shape="pill"
                    text="signup_with"
                    width="300"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handleCustomGoogleClick}
                    className="auth-google-pill"
                    aria-label="Sign up with Google"
                  >
                    <GoogleIcon />
                    <span>Sign up with Google</span>
                  </button>
                )}
              </div>

              <div className="auth-divider">
                <span>Or use your email address</span>
              </div>

              {infoMsg && isSignup && (
                <div className="auth-notice auth-notice--info">
                  <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{infoMsg}</span>
                </div>
              )}

              {signupError && (
                <div className="auth-notice auth-notice--error" role="alert">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{signupError}</span>
                </div>
              )}

              <form onSubmit={handleSignupSubmit} className="auth-form-stack">
                <div className="auth-field-wrap">
                  <label htmlFor="auth-signup-name" className="sr-only">
                    Full name
                  </label>
                  <User size={15} className="auth-field-icon" aria-hidden="true" />
                  <input
                    id="auth-signup-name"
                    type="text"
                    value={signupName}
                    onChange={e => setSignupName(e.target.value)}
                    placeholder="Full name"
                    autoComplete="name"
                    required
                    tabIndex={isSignup ? 0 : -1}
                    className="auth-pill-input"
                  />
                </div>

                <div className="auth-field-wrap">
                  <label htmlFor="auth-signup-email" className="sr-only">
                    Email address
                  </label>
                  <Mail size={15} className="auth-field-icon" aria-hidden="true" />
                  <input
                    id="auth-signup-email"
                    type="email"
                    value={signupEmail}
                    onChange={e => setSignupEmail(e.target.value)}
                    placeholder="Email address"
                    autoComplete="email"
                    required
                    tabIndex={isSignup ? 0 : -1}
                    className="auth-pill-input"
                  />
                </div>

                <div>
                  <div className="auth-field-wrap">
                    <label htmlFor="auth-signup-password" className="sr-only">
                      Password
                    </label>
                    <Lock size={15} className="auth-field-icon" aria-hidden="true" />
                    <input
                      id="auth-signup-password"
                      type={showSignupPw ? 'text' : 'password'}
                      value={signupPassword}
                      onChange={e => setSignupPassword(e.target.value)}
                      placeholder="Password"
                      autoComplete="new-password"
                      required
                      tabIndex={isSignup ? 0 : -1}
                      className="auth-pill-input auth-pill-input--pw"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPw(s => !s)}
                      aria-label={showSignupPw ? 'Hide password' : 'Show password'}
                      tabIndex={isSignup ? 0 : -1}
                      className="auth-pw-toggle"
                    >
                      {showSignupPw ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {signupPassword.length > 0 && (
                    <div className="auth-pw-chips" aria-live="polite">
                      {passwordChecks.map(c => (
                        <span key={c.label} className={`auth-pw-chip${c.pass ? ' pass' : ''}`}>
                          {c.pass ? <Check size={11} /> : <XIcon size={11} />}
                          {c.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <label className="auth-coppa-row">
                  <input
                    type="checkbox"
                    checked={ageConfirmed}
                    onChange={e => setAgeConfirmed(e.target.checked)}
                    required
                    tabIndex={isSignup ? 0 : -1}
                  />
                  <span>
                    I am 18+ (or 13+ with consent) and accept{' '}
                    <Link to="/legal" target="_blank" rel="noopener noreferrer" tabIndex={isSignup ? 0 : -1}>
                      Terms
                    </Link>{' '}
                    &amp;{' '}
                    <Link to="/legal#privacy" target="_blank" rel="noopener noreferrer" tabIndex={isSignup ? 0 : -1}>
                      Privacy
                    </Link>.
                  </span>
                </label>

                <ProgressButton
                  type="submit"
                  loading={signupLoading}
                  idleLabel="SIGN UP"
                  loadingLabel="CREATING…"
                  className="btn-primary auth-solid-cta"
                />
              </form>
            </div>
          </section>

          {/* ─── SLIDING INSET ATMOSPHERIC OVERLAY PANEL ─── */}
          <div className="auth-overlay-track" aria-hidden="false">
            <div className="auth-overlay-card">
              <MountainBackdrop />

              {/* Left Panel Copy (visible when in Sign Up mode — overlay sits on LEFT half) */}
              <div className={`auth-overlay-panel auth-overlay-left${isSignup ? ' is-visible' : ''}`}>
                <h2 className="auth-overlay-title">Welcome back</h2>
                <p className="auth-overlay-copy">
                  Login to review your latest cash flow, budgets, and investments.
                </p>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  tabIndex={isSignup ? 0 : -1}
                  className="auth-overlay-ghost-btn"
                >
                  LOGIN
                </button>
              </div>

              {/* Right Panel Copy (visible when in Login mode — overlay sits on RIGHT half) */}
              <div className={`auth-overlay-panel auth-overlay-right${!isSignup ? ' is-visible' : ''}`}>
                <h2 className="auth-overlay-title">Hello there</h2>
                <p className="auth-overlay-copy">
                  Begin your journey using FinSight, and master your capital today.
                </p>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  tabIndex={!isSignup ? 0 : -1}
                  className="auth-overlay-ghost-btn"
                >
                  SIGN UP
                </button>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      <OtpModal
        isOpen={otpState.isOpen}
        email={otpState.email}
        purpose={otpState.purpose}
        otpPreview={otpState.otpPreview}
        onVerify={handleVerifyOtp}
        onResend={handleResendOtp}
        onCancel={() => setOtpState(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
