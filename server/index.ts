import dotenv from 'dotenv';
import path from 'path';

// Load environment variables immediately before any routes or services load
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });

import http from 'http';
import https from 'https';
import fs from 'fs';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { initDatabase, ensureDatabaseReady, db } from './config/db';
import { initRedisChatStore, getRedisChatStatus } from './services/redisChatStore';
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import transactionRoutes from './routes/transactionRoutes';
import goalRoutes from './routes/goalRoutes';
import portfolioRoutes from './routes/portfolioRoutes';
import adminRoutes from './routes/adminRoutes';
import setuRoutes from './routes/setuRoutes';
import aiRoutes from './routes/aiRoutes';
import chatbotRoutes from './routes/chatbotRoutes';
import simulationRoutes from './routes/simulationRoutes';
import paymentRoutes from './routes/paymentRoutes';

const app = express();
const PORT = process.env.PORT || 5000;

// Trust reverse proxy (required for AWS ALB, Cloudflare, Vercel, Render, Heroku, Nginx)
app.set('trust proxy', 1);

// ═══════════════════════════════════════════════
// HELMET & SECURITY HEADERS
// ═══════════════════════════════════════════════
app.use(
  helmet({
    contentSecurityPolicy: false, // Handled via meta tag in index.html to allow dynamic integrations
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Enable Gzip / Deflate HTTP compression for JSON API & static payloads (> 1 KB)
app.use(compression({ threshold: 1024 }));

// ═══════════════════════════════════════════════
// HTTPS ENFORCEMENT & HSTS (SSL/TLS)
// ═══════════════════════════════════════════════

// Enforce HTTPS redirection in production or when ENFORCE_HTTPS=true (exempt Render /api/health probe)
app.use((req, res, next) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const forceHttps = process.env.ENFORCE_HTTPS === 'true' || isProduction;

  if (forceHttps) {
    if (req.path !== '/api/health') {
      const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
      if (!isHttps) {
        const host = req.headers.host || `localhost:${PORT}`;
        return res.redirect(301, `https://${host}${req.originalUrl || req.url}`);
      }
    }
    // Strict-Transport-Security (HSTS): 1 year duration, includes subdomains & preload
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  next();
});

// Additional HTTP Security Headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ═══════════════════════════════════════════════
// RESTRICTED CORS CONFIGURATION
// ═══════════════════════════════════════════════
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.replace(/\/$/, '')] : []),
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean) : []),
];

function isOriginAllowed(origin: string): boolean {
  const normalized = origin.replace(/\/$/, '');
  if (allowedOrigins.includes(normalized)) return true;

  // Allow Vercel preview & production deployments when explicitly enabled
  if (process.env.ALLOW_VERCEL_PREVIEWS === 'true' && /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app$/i.test(normalized)) {
    return true;
  }

  // Support wildcard entries in ALLOWED_ORIGINS like https://*.vercel.app
  return allowedOrigins.some(pattern => {
    if (!pattern.includes('*')) return false;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '[a-z0-9.-]+');
    return new RegExp(`^${escaped}$`, 'i').test(normalized);
  });
}

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (health checks, server-to-server, curl)
    if (!origin) return callback(null, true);

    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction) {
      return callback(null, isOriginAllowed(origin));
    }

    // In local development, permit localhost/127.0.0.1 on any port or listed origins
    if (isOriginAllowed(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) || /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true, // Required for HttpOnly auth cookies
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// Cookie Parser Middleware for HttpOnly JWT Tokens
app.use(cookieParser());

// Body Parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ═══════════════════════════════════════════════
// GLOBAL API & AUTH RATE LIMITING
// ═══════════════════════════════════════════════

// Global API Limiter: 400 requests per 15 min per IP
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests from this IP address, please try again after 15 minutes.',
  },
});
app.use('/api', globalLimiter);

// Strict Auth Limiter: 25 requests per 15 min per IP (protects OTP and brute force)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts from this IP. Please wait 15 minutes before trying again.',
  },
});
app.use('/api/auth', authLimiter);

// Health and Diagnostics check
app.get('/api/health', (_req, res) => {
  const isHttpsEnforced = process.env.NODE_ENV === 'production' || process.env.ENFORCE_HTTPS === 'true';
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    database: db.getStatus(),
    chatDatabase: getRedisChatStatus(),
    security: {
      httpsEnforced: isHttpsEnforced,
      hsts: isHttpsEnforced,
      trustProxy: true,
      tlsMode: process.env.SSL_KEY_PATH && process.env.SSL_CERT_PATH ? 'Native TLS' : 'Edge / Reverse Proxy TLS',
    },
  });
});

// Ensure MongoDB connection / fallback initialization has settled before data/auth routes execute
app.use('/api', async (_req, _res, next) => {
  await ensureDatabaseReady();
  next();
});

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/setu', setuRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/simulations', simulationRoutes);
app.use('/api/payment', paymentRoutes);

// Global Error Handler
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[FinSight Server Error]:', err);
  const status =
    err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
      ? err.status
      : 500;
  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(status).json({ error: message });
});

// Start Server: bind port immediately so Render / local Vite proxies never hit ECONNREFUSED during DB connect
async function start() {
  void initDatabase();
  void initRedisChatStore();

  const serverPort = Number(PORT);
  const sslKeyPath = process.env.SSL_KEY_PATH;
  const sslCertPath = process.env.SSL_CERT_PATH;
  const hasDirectSsl = sslKeyPath && sslCertPath && fs.existsSync(sslKeyPath) && fs.existsSync(sslCertPath);

  if (hasDirectSsl) {
    try {
      const sslOptions = {
        key: fs.readFileSync(sslKeyPath),
        cert: fs.readFileSync(sslCertPath),
      };
      https.createServer(sslOptions, app).listen(serverPort, '0.0.0.0', () => {
        console.log(`\n🔒 [FinSight Backend] Server running on HTTPS: https://127.0.0.1:${serverPort}`);
        console.log(`🛡️  [Security] Direct SSL/TLS Active (HSTS & HTTPS Enforced)`);
        console.log(`📡 [FinSight Backend] Mode: ${db.getStatus().mode}`);
        console.log(`🩺 [FinSight Backend] Health check: https://127.0.0.1:${serverPort}/api/health\n`);
      });
      return;
    } catch (sslErr: unknown) {
      const msg = sslErr instanceof Error ? sslErr.message : String(sslErr);
      console.warn('⚠️ [SSL] Failed to load direct SSL certificates, falling back to reverse proxy mode:', msg);
    }
  }

  const server = http.createServer(app);
  server.listen(serverPort, '0.0.0.0', () => {
    const isEnforced = process.env.NODE_ENV === 'production' || process.env.ENFORCE_HTTPS === 'true';
    console.log(`\n🚀 [FinSight Backend] Server running on http://127.0.0.1:${serverPort}`);
    console.log(`🛡️  [Security] HTTPS Enforcement: ${isEnforced ? 'ENABLED (Production & Proxy HSTS Active)' : 'DEV MODE (Disabled for localhost)'}`);
    console.log(`📡 [FinSight Backend] Mode: ${db.getStatus().mode}`);
    console.log(`🩺 [FinSight Backend] Health check: http://127.0.0.1:${serverPort}/api/health\n`);
  });
}

start().catch(err => {
  console.error('Failed to start FinSight server:', err);
});
