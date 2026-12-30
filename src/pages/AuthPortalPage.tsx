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
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import OtpModal from '../components/OtpModal';
import FinSightLogo from '../components/FinSightLogo';
import InteractiveCard3D from '../components/3d/InteractiveCard3D';
import TextDecode from '../components/motion/TextDecode';
import ProgressButton from '../components/motion/ProgressButton';
import SkeletonHandoff from '../components/motion/SkeletonHandoff';

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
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

  // Lock outer viewport vertical scrolling on desktop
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

  // Compact zero-shift password strength score
  const passwordStrength = useMemo(() => {
    const rules = [
      signupPassword.length >= 8,
      /[A-Z]/.test(signupPassword),
      /[0-9]/.test(signupPassword),
      /[^A-Za-z0-9]/.test(signupPassword),
    ];
    const score = rules.filter(Boolean).length;
    return {
      score,
      allPass: score === 4,
      label:
        score === 4
          ? 'Strong password'
          : score >= 2
            ? 'Add uppercase, number & symbol'
            : '8+ chars with A-Z, 0-9 & symbol',
    };
  }, [signupPassword]);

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
      setSignupError('Confirm you are 18+ (or 13+ with parental consent) to continue.');
      return;
    }
    if (!passwordStrength.allPass) {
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
      'Google OAuth is ready. Add VITE_GOOGLE_CLIENT_ID in .env to enable one-click popup sign-in.'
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
            maxWidth: 420,
            padding: '36px 32px',
            textAlign: 'center',
            zIndex: 2,
          }}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
            <Link to="/dashboard" aria-label="Go to Dashboard">
              <FinSightLogo size={52} className="app-logo auth-blend" style={{ cursor: 'pointer' }} />
            </Link>
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Active Session Found</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text2)', marginBottom: 24, lineHeight: 1.5 }}>
            Signed in as <strong style={{ color: 'var(--text)' }}>{data.userEmail || 'Active User'}</strong>.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%', padding: '11px', fontSize: 14 }}
              onClick={() => nav(data.isAdmin ? '/admin' : '/dashboard')}
            >
              Continue to Dashboard
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{
                width: '100%',
                padding: '11px',
                fontSize: 13.5,
                borderColor: 'rgba(239, 68, 68, 0.35)',
                color: '#f87171',
              }}
              onClick={() => logoutUser()}
            >
              Sign out &amp; switch account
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

      {/* Centered Sliding Dual Card */}
      <motion.div
        className="group-fade auth-frame-shell"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className={`glass-layer-3 auth-sliding-card${isSignup ? ' is-signup' : ''}`}>
          {/* ─── LEFT HALF: SIGN UP FORM (Revealed when overlay slides right) ─── */}
          <section
            aria-label="Create account"
            aria-hidden={!isSignup}
            className={`auth-form-pane auth-signup-pane${isSignup ? ' is-active' : ' is-inactive'}`}
          >
            <div className="auth-form-inner">
              {/* Mobile Brand Mark (<= 860px only) */}
              <div className="auth-mobile-brand">
                <FinSightLogo size={28} className="app-logo auth-blend" />
                <span>FinSight</span>
              </div>

              <h1 className="auth-title">Create account</h1>
              <p className="auth-subtitle">
                Private bank statement parsing and capital tracking.
              </p>

              <div className="auth-google-slot">
                {hasGoogleClientId ? (
                  <GoogleLogin
                    onSuccess={handleGoogleSuccess}
                    onError={() => setSignupError('Google sign-up was cancelled or failed.')}
                    theme="filled_black"
                    shape="pill"
                    text="signup_with"
                    width="320"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handleCustomGoogleClick}
                    className="auth-google-pill"
                    tabIndex={isSignup ? 0 : -1}
                  >
                    <GoogleIcon />
                    <span>Sign up with Google</span>
                  </button>
                )}
              </div>

              {infoMsg && isSignup && (
                <div className="auth-notice auth-notice--info">
                  <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="auth-divider">
                <span>or</span>
              </div>

              {signupError && (
                <div className="auth-notice auth-notice--error" role="alert">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{signupError}</span>
                </div>
              )}

              <form onSubmit={handleSignupSubmit} className="auth-form-stack">
                <div>
                  <label htmlFor="auth-signup-name" className="auth-field-label">
                    Full name
                  </label>
                  <div className="auth-field-wrap">
                    <User size={15} className="auth-field-icon" aria-hidden="true" />
                    <input
                      id="auth-signup-name"
                      type="text"
                      value={signupName}
                      onChange={e => setSignupName(e.target.value)}
                      placeholder="Your full name"
                      autoComplete="name"
                      required
                      tabIndex={isSignup ? 0 : -1}
                      className="input auth-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-signup-email" className="auth-field-label">
                    Email address
                  </label>
                  <div className="auth-field-wrap">
                    <Mail size={15} className="auth-field-icon" aria-hidden="true" />
                    <input
                      id="auth-signup-email"
                      type="email"
                      value={signupEmail}
                      onChange={e => setSignupEmail(e.target.value)}
                      placeholder="name@company.com"
                      autoComplete="email"
                      required
                      tabIndex={isSignup ? 0 : -1}
                      className="input auth-input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-signup-password" className="auth-field-label">
                    Password
                  </label>
                  <div className="auth-field-wrap">
                    <Lock size={15} className="auth-field-icon" aria-hidden="true" />
                    <input
                      id="auth-signup-password"
                      type={showSignupPw ? 'text' : 'password'}
                      value={signupPassword}
                      onChange={e => setSignupPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      required
                      tabIndex={isSignup ? 0 : -1}
                      className="input auth-input auth-input--pw"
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

                  {/* Fixed-height 4-segment meter avoids jumping layout while typing */}
                  <div className="auth-strength-meter" aria-live="polite">
                    <div className="auth-strength-bars">
                      {[1, 2, 3, 4].map(n => (
                        <span
                          key={n}
                          className={`auth-strength-bar${
                            signupPassword.length > 0 && passwordStrength.score >= n
                              ? passwordStrength.allPass
                                ? ' strong'
                                : ' active'
                              : ''
                          }`}
                        />
                      ))}
                    </div>
                    <span className={`auth-strength-text${passwordStrength.allPass ? ' strong' : ''}`}>
                      {signupPassword.length > 0 ? passwordStrength.label : '8+ chars, A-Z, 0-9 & symbol'}
                    </span>
                  </div>
                </div>

                <label className="auth-inline-check">
                  <input
                    type="checkbox"
                    checked={ageConfirmed}
                    onChange={e => setAgeConfirmed(e.target.checked)}
                    required
                    tabIndex={isSignup ? 0 : -1}
                  />
                  <span>
                    I am 18+ (or 13+ with consent) &amp; accept{' '}
                    <Link to="/legal" target="_blank" rel="noopener noreferrer" tabIndex={isSignup ? 0 : -1}>
                      Terms
                    </Link>{' '}
                    and{' '}
                    <Link to="/legal#privacy" target="_blank" rel="noopener noreferrer" tabIndex={isSignup ? 0 : -1}>
                      Privacy
                    </Link>.
                  </span>
                </label>

                <ProgressButton
                  type="submit"
                  loading={signupLoading}
                  idleLabel="Create Account"
                  loadingLabel="Creating Account…"
                  className="btn-primary auth-submit-btn"
                />

                <p className="auth-switch-prompt">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    tabIndex={isSignup ? 0 : -1}
                    className="auth-inline-switch"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            </div>
          </section>

          {/* ─── RIGHT HALF: LOGIN FORM (Active initially on /login) ─── */}
          <section
            aria-label="Sign in"
            aria-hidden={isSignup}
            className={`auth-form-pane auth-login-pane${!isSignup ? ' is-active' : ' is-inactive'}`}
          >
            <div className="auth-form-inner">
              {/* Mobile Brand Mark (<= 860px only) */}
              <div className="auth-mobile-brand">
                <FinSightLogo size={28} className="app-logo auth-blend" />
                <span>FinSight</span>
              </div>

              <h1 className="auth-title">Sign in to FinSight</h1>
              <p className="auth-subtitle">
                Audit cash flow, verify statement entries, and forecast runway.
              </p>

              <div className="auth-google-slot">
                {hasGoogleClientId ? (
                  <GoogleLogin
                    onSuccess={handleGoogleSuccess}
                    onError={() => setLoginError('Google sign-in was cancelled or failed.')}
                    theme="filled_black"
                    shape="pill"
                    text="continue_with"
                    width="320"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handleCustomGoogleClick}
                    className="auth-google-pill"
                    tabIndex={isSignup ? -1 : 0}
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                  </button>
                )}
              </div>

              {infoMsg && !isSignup && (
                <div className="auth-notice auth-notice--info">
                  <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="auth-divider">
                <span>or</span>
              </div>

              {loginError && (
                <div className="auth-notice auth-notice--error" role="alert">
                  <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="auth-form-stack">
                <div>
                  <label htmlFor="auth-login-email" className="auth-field-label">
                    Email address
                  </label>
                  <div className="auth-field-wrap">
                    <Mail size={15} className="auth-field-icon" aria-hidden="true" />
                    <input
                      id="auth-login-email"
                      type="email"
                      value={loginEmail}
                      onChange={e => setLoginEmail(e.target.value)}
                      placeholder="name@company.com"
                      autoComplete="email"
                      required
                      tabIndex={isSignup ? -1 : 0}
                      className="input auth-input"
                    />
                  </div>
                </div>

                <div>
                  <div className="auth-pw-label-row">
                    <label htmlFor="auth-login-password" className="auth-field-label" style={{ marginBottom: 0 }}>
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      tabIndex={isSignup ? -1 : 0}
                      className="auth-forgot-link"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="auth-field-wrap">
                    <Lock size={15} className="auth-field-icon" aria-hidden="true" />
                    <input
                      id="auth-login-password"
                      type={showLoginPw ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={e => setLoginPassword(e.target.value)}
                      placeholder="••••••••••••"
                      autoComplete="current-password"
                      required
                      tabIndex={isSignup ? -1 : 0}
                      className="input auth-input auth-input--pw"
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
                </div>

                <div className="auth-remember-row">
                  <label className="auth-inline-check" style={{ margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={e => setRememberMe(e.target.checked)}
                      tabIndex={isSignup ? -1 : 0}
                    />
                    <span>Remember me for 30 days</span>
                  </label>
                  <span className={`auth-session-tag${rememberMe ? ' active' : ''}`}>
                    {rememberMe ? '30D' : '24H'}
                  </span>
                </div>

                <ProgressButton
                  type="submit"
                  loading={loginLoading}
                  idleLabel="Enter Workspace"
                  loadingLabel="Authenticating…"
                  className="btn-primary auth-submit-btn"
                />

                <p className="auth-switch-prompt">
                  New to FinSight?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    tabIndex={isSignup ? -1 : 0}
                    className="auth-inline-switch"
                  >
                    Create free account
                  </button>
                </p>

                <div className="auth-legal-foot">
                  <Link to="/legal" tabIndex={isSignup ? -1 : 0}>Terms</Link>
                  <Link to="/legal#privacy" tabIndex={isSignup ? -1 : 0}>Privacy</Link>
                  <Link to="/legal#dmca" tabIndex={isSignup ? -1 : 0}>DMCA</Link>
                </div>
              </form>
            </div>
          </section>

          {/* ─── SLIDING SWISS SHOWCASE OVERLAY WING ─── */}
          <div className="auth-overlay-track" aria-hidden="false">
            <div className="auth-telemetry-slider">
              {/* Top Row: Brand Anchor + Subtle Slide Action */}
              <div className="auth-showcase-top">
                <div className="auth-showcase-brand">
                  <FinSightLogo size={28} className="app-logo auth-blend" />
                  <div>
                    <div className="auth-showcase-brand-name">FinSight</div>
                    <div className="type-overline" style={{ fontSize: 10.5 }}>Wealth Engine</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => switchMode(isSignup ? 'login' : 'signup')}
                  className="auth-showcase-pill-btn"
                >
                  {isSignup ? (
                    <>
                      <ArrowLeft size={13} /> Sign in
                    </>
                  ) : (
                    <>
                      Sign up <ArrowRight size={13} />
                    </>
                  )}
                </button>
              </div>

              {/* Centerpiece Headline + Unclipped Interactive 3D Ledger Card */}
              <div className="auth-showcase-hero">
                <h2 className="type-editorial-display auth-showcase-headline">
                  {isSignup ? (
                    <>
                      Start Your{' '}
                      <TextDecode text="Ledger." style={{ color: 'var(--text3)' }} />
                    </>
                  ) : (
                    <>
                      Personal Capital,{' '}
                      <TextDecode text="Measured." style={{ color: 'var(--text3)' }} />
                    </>
                  )}
                </h2>

                <div className="auth-showcase-card-stage">
                  <div className="auth-showcase-card-scale">
                    <InteractiveCard3D
                      balance={0}
                      stealthMode={true}
                      userName={isSignup ? 'New Portfolio' : 'Encrypted Ledger'}
                      bankName="FinSight"
                      currency="₹"
                    />
                  </div>
                </div>
              </div>

              {/* Architectural Capabilities Footer */}
              <div className="auth-showcase-specs">
                <div className="auth-showcase-spec-cell">
                  <div className="type-overline" style={{ fontSize: 11 }}>Input</div>
                  <div className="auth-spec-val">PDF, CSV, Excel</div>
                </div>
                <div className="auth-showcase-spec-cell">
                  <div className="type-overline" style={{ fontSize: 11 }}>Split</div>
                  <div className="auth-spec-val">12 Categories</div>
                </div>
                <div className="auth-showcase-spec-cell">
                  <div className="type-overline" style={{ fontSize: 11 }}>Security</div>
                  <div className="mono auth-spec-val">AES-256 + TLS</div>
                </div>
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
