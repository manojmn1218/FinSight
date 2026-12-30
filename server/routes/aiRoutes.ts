import { Router, Response } from 'express';
import { authenticateToken, type AuthenticatedRequest } from '../middleware/auth';
import { parseStatementWithAi, parsePdfBufferWithAi, reclassifyTransactionsWithAi } from '../services/aiStatementParser';
import { db } from '../config/db';
import { getErrorMessage, getParamString } from '../utils/helpers';
import { enqueueBackgroundJob, getBackgroundJob } from '../services/jobQueue';
import type { TransactionDocument } from '../types';

const router = Router();

// GET /api/ai/status — check active AI engine status
router.get('/status', (_req, res: Response) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== 'your_gemini_api_key_here');
  return res.json({
    hasGeminiKey: hasKey,
    activeProvider: hasKey ? 'gemini' : 'heuristic_fallback',
    model: hasKey ? 'gemini-3.5-flash-lite' : 'smart-nlp-engine',
    version: '2.5',
    features: [
      'Automatic Bank Statement OCR/Text Classification',
      'Merchant Entity Normalization',
      'Strict 12-Category Financial Mapping',
      'Debit/Credit Sign Detection',
      'Recurring Subscription Flagging',
    ],
  });
});

// POST /api/ai/configure-key — configure & test Google Gemini API key
router.post('/configure-key', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 15) {
      return res.status(400).json({ error: 'Please provide a valid Google Gemini API key.' });
    }

    const key = apiKey.trim();

    // Verify key with a fast test call to Gemini 2.5 Flash
    const { GoogleGenAI } = await import('@google/genai');
    const ai = new GoogleGenAI({ apiKey: key });

    try {
      await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: 'Ping test',
        config: { maxOutputTokens: 5 },
      });
    } catch (testErr: unknown) {
      const msg = getErrorMessage(testErr, 'Invalid API key or unauthorized');
      console.error('[AI Config] Gemini key validation failed:', msg);
      return res.status(400).json({
        error: `Gemini API key verification failed: ${msg}. Please verify your key at https://aistudio.google.com.`,
      });
    }

    // Set in runtime process.env
    process.env.GEMINI_API_KEY = key;

    // Update .env file safely
    try {
      const fs = await import('fs');
      const path = await import('path');
      const envPath = path.resolve(process.cwd(), '.env');
      if (fs.existsSync(envPath)) {
        let content = fs.readFileSync(envPath, 'utf-8');
        if (content.includes('GEMINI_API_KEY=')) {
          content = content.replace(/GEMINI_API_KEY=.*$/m, `GEMINI_API_KEY=${key}`);
        } else {
          content += `\nGEMINI_API_KEY=${key}\n`;
        }
        fs.writeFileSync(envPath, content, 'utf-8');
      }
    } catch (envWriteErr) {
      console.warn('[AI Config] Could not persist key to .env file:', envWriteErr);
    }

    return res.json({
      success: true,
      message: 'Google Gemini AI connected and verified successfully!',
      activeProvider: 'gemini',
      model: 'gemini-3.5-flash-lite',
    });
  } catch (error: unknown) {
    console.error('[AI Config] Setup error:', error);
    return res.status(500).json({ error: getErrorMessage(error, 'Failed to configure Gemini API key.') });
  }
});

// POST /api/ai/parse-statement — parse raw PDF text lines or direct PDF file with Gemini / Fallback
router.post('/parse-statement', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const { lines, fileBase64, filename, password } = req.body;

    // Check user statement upload limits for Basic plan
    const user = await db.findUserByEmail(userEmail);
    if (user && user.currentPlan === 'Basic' && (user.statementUploadsCount || 0) >= 3) {
      return res.status(403).json({
        error: 'Statement upload limit reached: Basic accounts are limited to 3 PDF statement uploads. Upgrade to Pro for unlimited uploads.',
        code: 'UPLOAD_LIMIT_REACHED',
      });
    }

    // Direct PDF file multimodal ingestion
    if (fileBase64 && typeof fileBase64 === 'string') {
      let cleanB64 = fileBase64.trim();
      if (cleanB64.includes(',')) {
        cleanB64 = cleanB64.split(',')[1];
      }
      const buffer = Buffer.from(cleanB64, 'base64');
      const result = await parsePdfBufferWithAi(buffer, filename, password);
      return res.json(result);
    }

    if (!Array.isArray(lines) || lines.length === 0) {
      return res.status(400).json({
        error: 'Invalid request: please provide either "lines" array or "fileBase64" bank statement data.',
      });
    }

    // Process extracted lines with AI parser
    const result = await parseStatementWithAi(lines);

    return res.json(result);
  } catch (error: unknown) {
    console.error('[AI Route] Statement parse error:', error);
    return res.status(500).json({
      error: getErrorMessage(error, 'Failed to parse statement with AI.'),
    });
  }
});

async function executeReclassificationJob(userEmail: string, currentTxns: TransactionDocument[]) {
  const itemsToClassify = currentTxns.map(t => ({
    id: t.id,
    date: t.date,
    amount: t.amount,
    description: t.description,
    rawDescription: t.rawDescription,
    currentCategory: t.category,
  }));

  const result = await reclassifyTransactionsWithAi(itemsToClassify);

  // Batch updates in a single bulkWrite / local save call (eliminates N+1 DB writes)
  const patches: Array<{ id: string; updates: Partial<TransactionDocument> }> = result.items.map(item => {
    const updatePayload: Partial<TransactionDocument> = {
      category: item.category,
      isRecurring: item.isRecurring,
    };
    if (item.cleanMerchant && item.cleanMerchant !== 'Bank Transaction' && item.cleanMerchant !== 'Upi') {
      updatePayload.description = item.cleanMerchant;
    }
    return { id: item.id, updates: updatePayload };
  });

  const updatedCount = await db.bulkUpdateTransactions(userEmail, patches);
  const refreshedTxns = await db.getTransactions(userEmail);

  return {
    message: `Successfully reclassified ${updatedCount} transaction(s) with ${result.model}`,
    provider: result.provider,
    model: result.model,
    updatedCount,
    transactions: refreshedTxns,
  };
}

// POST /api/ai/reclassify — reclassify transactions synchronously or via background queue (?async=true)
router.post('/reclassify', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const currentTxns = await db.getTransactions(userEmail);

    if (!currentTxns || currentTxns.length === 0) {
      return res.status(400).json({ error: 'No transactions found to reclassify.' });
    }

    const runAsync = req.query.async === 'true' || req.body?.async === true;
    if (runAsync) {
      const job = await enqueueBackgroundJob(
        'ai-reclassify',
        userEmail,
        `Queued ${currentTxns.length} transaction(s) for AI categorization…`,
        async updateProgress => {
          await updateProgress(`Analyzing ${currentTxns.length} transaction(s) with FinSight AI…`);
          return executeReclassificationJob(userEmail, currentTxns);
        }
      );

      return res.status(202).json({
        queued: true,
        jobId: job.id,
        status: job.status,
        progressMessage: job.progressMessage,
      });
    }

    const payload = await executeReclassificationJob(userEmail, currentTxns);
    return res.json(payload);
  } catch (error: unknown) {
    console.error('[AI Reclassify Route] Error:', error);
    return res.status(500).json({
      error: getErrorMessage(error, 'Failed to reclassify transactions with AI.'),
    });
  }
});

// GET /api/ai/jobs/:jobId — poll background AI task status
router.get('/jobs/:jobId', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const jobId = getParamString(req.params.jobId).trim();
    const job = await getBackgroundJob(jobId, req.user!.email);
    if (!job) {
      return res.status(404).json({ error: 'Background job not found or expired.' });
    }
    return res.json({ job });
  } catch (error: unknown) {
    return res.status(500).json({
      error: getErrorMessage(error, 'Failed to check background job status.'),
    });
  }
});

export default router;
