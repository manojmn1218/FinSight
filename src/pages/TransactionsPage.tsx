import React, { useState, useRef, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FileText, Search, Trash2, ChevronDown, ArrowUpDown,
  CheckCircle2, AlertCircle, Loader2, Lock, Eye, EyeOff, Landmark,
  Check, X, Sliders,
  ShieldCheck, RefreshCw, Layers, ChevronLeft, ChevronRight
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { parsePdfFile, extractTransactions, extractClosingBalance, PasswordRequiredError } from '../utils/transactionParser';
import { CATEGORIES, CATEGORY_CONFIG } from '../utils/types';
import type { Category, Transaction } from '../utils/types';
import { Link } from 'react-router-dom';
import CategoryIcon from '../components/CategoryIcon';
import { api, type AiParseResponse, type AiStatusResponse } from '../services/api';
import { formatCurrency, getErrorMessage } from '../utils/format';
import PageHero from '../components/PageHero';
import SwipeableRow from '../components/motion/SwipeableRow';
import ExpandingSearch from '../components/motion/ExpandingSearch';
import ProgressButton from '../components/motion/ProgressButton';
import SkeletonHandoff from '../components/motion/SkeletonHandoff';
import { pushToast } from '../utils/toast';
import { useDebounce } from '../utils/useDebounce';

interface AiStagedTransaction {
  id: string;
  selected: boolean;
  date: string;
  cleanMerchant: string;
  rawDescription: string;
  amount: number;
  category: Category;
  isRecurring: boolean;
  confidence: number;
  balance?: number;
}

/**
 * Normalizes and formats transaction descriptions into a rich merchant title & subtitle.
 * Handles UPI paths, bank codes, and legacy collapsed tags gracefully.
 */
function formatTransactionDisplay(tx: Transaction) {
  const raw = (tx.description || '').trim();
  const isCredit = tx.amount > 0;
  let title = raw;
  let subtitle = '';

  // 1. If it's a bare or collapsed label ("Upi", "UPI", "UPI Transfer", "Bank Upi Transfer", "Imps", "Transfer", "Tfr", etc.)
  if (!raw || /^(upi|upi transfer|imps|imps transfer|neft|neft transfer|rtgs|transfer|bank upi transfer|bank transaction|tfr|trfr|trf|acc tfr|a\/c tfr|account transfer)$/i.test(raw)) {
    const typeLabel = /imps/i.test(raw) ? 'IMPS' : /neft/i.test(raw) ? 'NEFT' : /tfr|transfer/i.test(raw) ? 'A/C Transfer' : 'UPI';
    const cat = tx.category || 'Transfer';

    const categoryTitles: Record<string, string> = {
      'Food & Dining': `${cat} (${typeLabel} Payment)`,
      'Shopping': `${cat} (${typeLabel} Purchase)`,
      'Transport': `${cat} (Ride / Fuel)`,
      'Utilities': `${cat} (Utility Bill Payment)`,
      'Rent': `House Rent (${typeLabel} Transfer)`,
      'Subscriptions': `Subscription (${typeLabel} Auto-Debit)`,
      'Health': `Health & Medical (${typeLabel} Payment)`,
      'Education': `Education & Course Fee`,
      'Salary': `Salary (Direct Deposit)`,
      'ATM': `ATM Cash Withdrawal`,
      'Transfer': isCredit ? `${typeLabel} Money Received` : `${typeLabel} Money Sent`,
      'Other': isCredit ? `${typeLabel} Credit Inflow` : `${typeLabel} Digital Payment`,
    };

    title = categoryTitles[cat] || (isCredit ? `${typeLabel} Transfer Inflow` : `${typeLabel} Payment`);
    subtitle = `${typeLabel} — ${isCredit ? 'Credit Inflow' : 'Debit Outflow'}`;
    return { title, subtitle };
  }

  // 1b. Handle Account Transfers / TFR descriptions (e.g. "Interest Dep Tfr", "Cdm... Wdl Tfr", "Acc Tfr")
  if (/\b(tfr|trfr|trf|acc tfr|a\/c tfr)\b/i.test(raw)) {
    if (/interest\s*dep/i.test(raw)) {
      return {
        title: 'Interest Deposit Transfer',
        subtitle: `Bank A/C Interest (${isCredit ? 'Credit Inflow' : 'Debit'})`,
      };
    }
    if (/interest\s*wdl/i.test(raw)) {
      return {
        title: 'Interest Withdrawal Transfer',
        subtitle: `Bank A/C Interest Adjustment (${isCredit ? 'Credit' : 'Debit Outflow'})`,
      };
    }
    if (/cdm/i.test(raw)) {
      const isDep = /dep/i.test(raw);
      return {
        title: isDep ? 'CDM Cash Deposit Transfer' : 'CDM Cash Withdrawal Transfer',
        subtitle: `Cash Deposit Machine (${isDep ? 'Credit Inflow' : 'Debit Outflow'})`,
      };
    }
    if (/\b(?:dep|deposit)\s*tfr\b/i.test(raw)) {
      return {
        title: 'Account Deposit Transfer',
        subtitle: `Direct Bank Deposit (${isCredit ? 'Credit Inflow' : 'Debit'})`,
      };
    }
    if (/\b(?:wdl|withdrawal)\s*tfr\b/i.test(raw)) {
      return {
        title: 'Account Withdrawal Transfer',
        subtitle: `Direct Bank Withdrawal (${isCredit ? 'Credit' : 'Debit Outflow'})`,
      };
    }
    return {
      title: raw.replace(/\b(tfr|trf|trfr)\b/gi, 'Transfer').trim(),
      subtitle: `Account Transfer (${isCredit ? 'Credit Inflow' : 'Debit Outflow'})`,
    };
  }

  // 2. Check for leading date pattern: "05/10/2026 - - UPI/DR/..."
  const datePrefixMatch = title.match(/^(\d{2}[-/]\d{2}[-/]\d{2,4})\s*[-:–\s]*(.*)$/);
  if (datePrefixMatch) {
    title = datePrefixMatch[2] || title;
    subtitle = datePrefixMatch[1];
  }

  // 3. Match Indian UPI format: UPI/DR/123456789012/MERCHANT/BANK/...
  const upiMatch = title.match(/UPI[/\-_](?:DR|CR)?[/\-_]?(\d+)(?:[/\-_]([^/\-_]+))?(?:[/\-_]([^/\-_]+))?/i);
  if (upiMatch) {
    const ref = upiMatch[1];
    const partA = (upiMatch[2] || '').trim();
    const partB = (upiMatch[3] || '').trim();

    const gatewayIgnore = /^(PYTM|PAYTM|OKAXIS|OKHDFCBANK|OKSBI|OKICICI|YESB|HDFCBANK|SBI|ICICI|AXIS|AIRP|YES|PUNB|BARB|CNRB|DR|CR)$/i;

    let merchant = '';
    if (partA && !gatewayIgnore.test(partA) && !/^\d+$/.test(partA)) {
      merchant = partA;
    } else if (partB && !gatewayIgnore.test(partB) && !/^\d+$/.test(partB)) {
      merchant = partB;
    }

    if (merchant) {
      return {
        title: merchant.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()),
        subtitle: `UPI Ref: ${ref}` + (partB && partB !== merchant ? `, ${partB}` : ''),
      };
    } else {
      return {
        title: `UPI Payment (Ref #${ref.slice(-6)})`,
        subtitle: `UPI Ref: ${ref} (${isCredit ? 'Credit' : 'Debit'})`,
      };
    }
  }

  // 4. Handle general slash-separated: e.g. CMS/1234/AMAZON/
  if (title.includes('/')) {
    const parts = title.split('/').map(p => p.trim()).filter(Boolean);
    const ignoreList = /^(UPI|NEFT|IMPS|RTGS|ACH|POS|ECOM|CMS|ATM|NFS|INB|MB|DR|CR|PYTM|PAYTM|OKAXIS|OKHDFCBANK|OKSBI|OKICICI|HDFC|ICICI|SBI|AXIS)$/i;
    const candidate = parts.find(p => {
      const stripped = p.replace(/^[-_\s]+|[-_\s]+$/g, '');
      return stripped.length >= 3 && !/^\d+$/.test(stripped) && !ignoreList.test(stripped);
    });

    if (candidate) {
      subtitle = raw;
      title = candidate;
    }
  }

  // 5. Clean common prefixes and handles
  title = title.replace(/^(?:[-_\s]*)(?:UPI|NEFT|IMPS|RTGS|ACH|POS|ECOM|CMS|ATM|NFS|INB|MB|TRANSFER TO|SENT TO|RECEIVED FROM)[\s/:_-]+/gi, '');
  title = title.replace(/@[a-zA-Z0-9._-]+/g, '');
  title = title.replace(/[-_/:.*#|]+/g, ' ').replace(/\s{2,}/g, ' ').trim();

  // 6. Capitalize nicely
  if (title.length >= 2 && !title.startsWith(':')) {
    title = title
      .split(' ')
      .filter(w => w.length > 0 && !/^\d+$/.test(w))
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  return {
    title: title || raw || 'Transaction',
    subtitle: subtitle || (raw !== title ? raw : ''),
  };
}

export default function TransactionsPage() {
  const { data, addTransactions, updateTransaction, deleteTransaction, clearTransactions, refreshUserData } = useFinance();
  const fmt = (n: number) => formatCurrency(n, !!data.stealthMode);
  const txns = useMemo(() => data.transactions || [], [data.transactions]);
  const [replaceExisting, setReplaceExisting] = useState(true);

  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parsingStage, setParsingStage] = useState('Extracting statement text…');
  const [parseResult, setParseResult] = useState<{
    count: number;
    range: string;
    provider?: string;
    model?: string;
    closingBalanceApplied?: number;
  } | null>(null);
  const [parseError, setParseError] = useState('');
  const [detectedClosingBalance, setDetectedClosingBalance] = useState<number | undefined>(undefined);
  const [syncClosingBalance, setSyncClosingBalance] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 200);
  const [catFilter, setCatFilter] = useState<Category | 'all'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [inspectedTx, setInspectedTx] = useState<Transaction | null>(null);
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState<number>(25);
  const fileRef = useRef<HTMLInputElement>(null);

  // --- AI Engine Info ---
  const [aiStatus, setAiStatus] = useState<AiStatusResponse | null>(null);

  useEffect(() => {
    api.getAiStatus()
      .then(res => setAiStatus(res))
      .catch(() => {
        setAiStatus({
          hasGeminiKey: false,
          activeProvider: 'heuristic_fallback',
          model: 'smart-nlp-engine',
          version: '2.5',
          features: ['Merchant Normalization', '12-Category Mapping'],
        });
      });
  }, []);

  // --- Password modal state ---
  const [needsPassword, setNeedsPassword] = useState(false);
  const [pdfPassword, setPdfPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // --- AI Review Modal State ---
  const [showAiReview, setShowAiReview] = useState(false);
  const [stagedTransactions, setStagedTransactions] = useState<AiStagedTransaction[]>([]);
  const [aiReviewMeta, setAiReviewMeta] = useState<AiParseResponse | null>(null);
  const [editingStagedCat, setEditingStagedCat] = useState<string | null>(null);

  // --- Gemini API Key Modal & Reclassification State ---
  const [showAiKeyModal, setShowAiKeyModal] = useState(false);
  const [inputApiKey, setInputApiKey] = useState('');
  const [testingKey, setTestingKey] = useState(false);
  const [keyModalError, setKeyModalError] = useState('');
  const [keyModalSuccess, setKeyModalSuccess] = useState('');
  const [reclassifying, setReclassifying] = useState(false);
  const [reclassifyMsg, setReclassifyMsg] = useState('');

  const handleSaveGeminiKey = async () => {
    if (!inputApiKey.trim()) {
      setKeyModalError('Please paste your Google Gemini API key.');
      return;
    }
    setTestingKey(true);
    setKeyModalError('');
    setKeyModalSuccess('');
    try {
      const res = await api.configureGeminiKey(inputApiKey.trim());
      setKeyModalSuccess(res.message || 'Gemini AI connected!');
      setAiStatus({
        hasGeminiKey: true,
        activeProvider: 'gemini',
        model: res.model || 'gemini-3.5-flash-lite',
        version: '3.5',
        features: [
          'Automatic Bank Statement OCR/Text Classification',
          'Merchant Entity Normalization',
          'Strict 12-Category Financial Mapping',
          'Debit/Credit Sign Detection',
          'Recurring Subscription Flagging',
        ],
      });
      setInputApiKey('');
      setTimeout(() => {
        setShowAiKeyModal(false);
        setKeyModalSuccess('');
      }, 1500);
    } catch (err: unknown) {
      setKeyModalError(getErrorMessage(err, 'Failed to verify API key. Please check and try again.'));
    } finally {
      setTestingKey(false);
    }
  };

  const handleReclassifyAll = async () => {
    if (reclassifying) return;
    setReclassifying(true);
    setReclassifyMsg('Queueing background AI classification job…');
    try {
      const queued = await api.reclassifyWithAiAsync();
      setReclassifyMsg(queued.progressMessage || 'Background job started…');

      const startedAt = Date.now();
      while (Date.now() - startedAt < 120_000) {
        await new Promise(resolve => setTimeout(resolve, 900));
        const { job } = await api.getAiJobStatus(queued.jobId);
        if (job.progressMessage) {
          setReclassifyMsg(job.progressMessage);
        }
        if (job.status === 'completed') {
          await refreshUserData();
          pushToast(
            'AI Re-categorization Complete',
            job.result?.message || 'Transactions updated in the background.',
            'success'
          );
          return;
        }
        if (job.status === 'failed') {
          throw new Error(job.error || 'Background reclassification job failed.');
        }
      }

      throw new Error('Background AI classification timed out.');
    } catch (err: unknown) {
      pushToast('Reclassification Failed', getErrorMessage(err, 'Failed to reclassify transactions.'), 'warning');
    } finally {
      setReclassifying(false);
      setReclassifyMsg('');
    }
  };

  const readFileBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const resStr = (reader.result as string) || '';
        const commaIdx = resStr.indexOf(',');
        resolve(commaIdx !== -1 ? resStr.slice(commaIdx + 1) : resStr);
      };
      reader.onerror = () => reject(new Error('Failed to read file from disk.'));
      reader.readAsDataURL(file);
    });
  };

  // --- Core parse logic ---
  const doParse = async (file: File, password?: string) => {
    setParsing(true);
    setParsingStage('Analyzing PDF bank statement…');
    setParseError('');
    setParseResult(null);

    try {
      const base64Content = await readFileBase64(file);
      let lines: string[] = [];
      let clientExtractedOk = false;

      // 1. Try fast in-browser text extraction
      try {
        setParsingStage('Extracting text from PDF pages…');
        lines = await parsePdfFile(file, password);
        if (lines && lines.length > 0) {
          clientExtractedOk = true;
        }
      } catch (clientErr) {
        if (clientErr instanceof PasswordRequiredError) {
          throw clientErr;
        }
        console.warn('[TransactionsPage] In-browser PDF extraction error, falling back to direct multimodal parsing:', clientErr);
      }

      setParsingStage(
        aiStatus?.activeProvider === 'gemini'
          ? 'Google Gemini AI analyzing statement & classifying categories…'
          : 'Smart Neural Engine analyzing statement & classifying categories…'
      );

      let aiResult: AiParseResponse | null = null;

      // 2. If lines extracted, try text AI parser
      if (clientExtractedOk && lines.length > 0) {
        try {
          aiResult = await api.parseStatementWithAi(lines);
        } catch (apiErr: unknown) {
          console.warn('[TransactionsPage] Text AI parse failed, checking multimodal direct upload:', apiErr);
        }
      }

      // 3. If text parser yielded 0 transactions or failed, use direct PDF multimodal engine
      if (!aiResult || !aiResult.transactions || aiResult.transactions.length === 0) {
        setParsingStage('Google Gemini Multimodal parsing document structure directly…');
        try {
          aiResult = await api.parseStatementFileWithAi(base64Content, file.name, password);
        } catch (fileErr) {
          console.warn('[TransactionsPage] Multimodal file parse error:', fileErr);
          // If we had lines from client, try regex heuristic fallback
          if (lines.length > 0) {
            const localTxns = extractTransactions(lines);
            const fallbackBal = extractClosingBalance(lines, localTxns);
            aiResult = {
              provider: 'heuristic_fallback',
              model: 'client-nlp-fallback',
              summary: {
                totalTransactions: localTxns.length,
                totalDebits: localTxns.filter(t => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0),
                totalCredits: localTxns.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0),
                closingBalance: fallbackBal,
                categoriesFound: {},
              },
              transactions: localTxns.map(t => ({
                id: t.id,
                date: t.date,
                rawDescription: t.description,
                cleanMerchant: t.description,
                amount: t.amount,
                category: t.category,
                isRecurring: t.isRecurring,
                confidence: 0.85,
                balance: t.balance,
              })),
            };
          } else {
            throw fileErr;
          }
        }
      }

      if (!aiResult?.transactions || aiResult.transactions.length === 0) {
        setParseError('Could not find recognizable transactions in this statement. Please verify the file format.');
        setParsing(false);
        return;
      }

      // Check if statement has a closing balance or latest transaction running balance
      let detectedBal = aiResult.summary?.closingBalance;
      if (detectedBal === undefined || isNaN(detectedBal)) {
        detectedBal = extractClosingBalance(lines, aiResult.transactions);
      }
      setDetectedClosingBalance(detectedBal);
      setSyncClosingBalance(detectedBal !== undefined);

      const staged: AiStagedTransaction[] = aiResult.transactions.map(t => ({
        id: t.id,
        selected: true,
        date: t.date,
        cleanMerchant: t.cleanMerchant,
        rawDescription: t.rawDescription,
        amount: t.amount,
        category: t.category,
        isRecurring: t.isRecurring,
        confidence: t.confidence,
        balance: t.balance,
      }));

      setStagedTransactions(staged);
      setAiReviewMeta(aiResult);
      setShowAiReview(true);

      setNeedsPassword(false);
      setPdfPassword('');
      setPendingFile(null);
      setPasswordError('');
    } catch (err) {
      if (err instanceof PasswordRequiredError || (err instanceof Error && err.message.toLowerCase().includes('password'))) {
        setPendingFile(file);
        setNeedsPassword(true);
        setPasswordError(password ? 'Incorrect password. Please try again.' : '');
      } else {
        const message = err instanceof Error ? err.message : String(err);
        setParseError(message || "Failed to parse the PDF. Make sure it's a valid bank statement.");
        console.error('[TransactionsPage] Parsing exception:', err);
      }
    } finally {
      setParsing(false);
    }
  };

  const handleApproveAiTransactions = async () => {
    const selected = stagedTransactions.filter(t => t.selected);
    if (selected.length === 0) {
      setParseError('Please select at least one transaction to import.');
      return;
    }

    const txnsToImport: Transaction[] = selected.map(t => ({
      id: 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
      date: t.date,
      description: t.cleanMerchant,
      rawDescription: t.rawDescription || t.cleanMerchant,
      amount: t.amount,
      category: t.category,
      isRecurring: t.isRecurring,
      balance: t.balance,
      source: 'pdf',
    }));

    const balToApply = syncClosingBalance ? detectedClosingBalance : undefined;

    if (replaceExisting && txns.length > 0) {
      await clearTransactions();
    }

    await addTransactions(txnsToImport, balToApply);

    const dates = txnsToImport.map(t => t.date).sort();
    const from = new Date(dates[0]).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const to = new Date(dates[dates.length - 1]).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

    setParseResult({
      count: txnsToImport.length,
      range: from === to ? from : `${from} – ${to}`,
      provider: aiReviewMeta?.provider === 'gemini'
        ? 'Google Gemini 2.5 Flash'
        : aiReviewMeta?.provider === 'pandas'
          ? 'Python Pandas Engine'
          : 'Smart Neural Engine',
      model: aiReviewMeta?.model,
      closingBalanceApplied: balToApply,
    });

    setShowAiReview(false);
    setStagedTransactions([]);
    setAiReviewMeta(null);
  };

  const doParseTabular = async (file: File) => {
    setParsing(true);
    setParsingStage('Reading spreadsheet statement with Python Pandas…');
    setParseError('');
    setParseResult(null);

    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const resStr = (reader.result as string) || '';
          const commaIdx = resStr.indexOf(',');
          resolve(commaIdx !== -1 ? resStr.slice(commaIdx + 1) : resStr);
        };
        reader.onerror = () => reject(new Error('Failed to read file from disk.'));
      });
      reader.readAsDataURL(file);
      const base64Content = await base64Promise;

      setParsingStage('Pandas & NumPy engine auto-discovering columns & categorizing…');
      const res = await api.parseStatementWithPandas(base64Content, file.name);

      if (!res.transactions || res.transactions.length === 0) {
        setParseError('No valid transaction rows found in this spreadsheet.');
        setParsing(false);
        return;
      }

      const staged: AiStagedTransaction[] = res.transactions.map((t, idx) => ({
        id: 'tb_' + Date.now().toString(36) + '_' + idx,
        selected: true,
        date: t.date,
        cleanMerchant: t.description,
        rawDescription: t.originalNarration || t.description,
        amount: t.amount,
        category: t.category,
        isRecurring: false,
        confidence: 0.95,
        balance: t.balance,
      }));

      // Auto-extract closing balance if any transaction has balance
      const lastWithBal = [...res.transactions].reverse().find(t => t.balance !== undefined && t.balance !== null);
      const detectedBal = lastWithBal ? lastWithBal.balance : undefined;
      setDetectedClosingBalance(detectedBal);
      setSyncClosingBalance(detectedBal !== undefined);

      setStagedTransactions(staged);
      setAiReviewMeta({
        provider: 'pandas',
        model: 'pandas-vectorized-engine',
        summary: {
          totalTransactions: res.totalTransactions,
          totalDebits: res.summary.totalExpenses,
          totalCredits: res.summary.totalIncome,
          closingBalance: detectedBal,
          bankDetected: res.filename,
          categoriesFound: res.summary.categoryBreakdown,
        },
        transactions: staged,
      });

      setShowAiReview(true);
      setNeedsPassword(false);
      setPdfPassword('');
      setPendingFile(null);
      setPasswordError('');
    } catch (err: unknown) {
      console.error('[TransactionsPage] Pandas parsing error:', err);
      setParseError(getErrorMessage(err, 'Failed to process statement with Pandas service.'));
    } finally {
      setParsing(false);
    }
  };

  const handleFile = async (file: File) => {
    if (data.currentPlan === 'Basic' && (data.statementUploadsCount || 0) >= 3) {
      setParseError('Statement upload limit reached: Basic accounts are limited to 3 statement uploads. Upgrade to Pro for unlimited statements.');
      return;
    }
    const ext = file.name.toLowerCase();
    const isPdf = ext.endsWith('.pdf');
    const isTabular = ext.endsWith('.csv') || ext.endsWith('.xlsx') || ext.endsWith('.xls');

    if (!isPdf && !isTabular) {
      setParseError('Please upload a valid PDF, CSV, or Excel (.xlsx/.xls) statement.');
      return;
    }

    if (isTabular) {
      await doParseTabular(file);
      return;
    }

    await doParse(file);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile || !pdfPassword.trim()) return;
    setPasswordError('');
    await doParse(pendingFile, pdfPassword.trim());
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  // --- Filtering & Sorting ---
  const filtered = useMemo(() => {
    let list = [...txns];
    if (debouncedSearch.trim()) {
      const s = debouncedSearch.toLowerCase().trim();
      list = list.filter(t => t.description.toLowerCase().includes(s) || t.category.toLowerCase().includes(s));
    }
    if (catFilter !== 'all') {
      list = list.filter(t => t.category === catFilter);
    }
    list.sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'date') return mul * (a.date.localeCompare(b.date));
      return mul * (Math.abs(a.amount) - Math.abs(b.amount));
    });
    return list;
  }, [txns, debouncedSearch, catFilter, sortBy, sortDir]);

  const totalPages = Math.ceil(filtered.length / perPage);
  const paged = filtered.slice(page * perPage, (page + 1) * perPage);

  const totalIncome = txns.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const totalExpense = txns.filter(t => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);

  const toggleSort = (field: 'date' | 'amount') => {
    if (sortBy === field) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, width: '100%' }}>
      {/* ═══════════════════════════════════════════════ */}
      {/* FULL-BLEED LEDGER HERO & 4-CARD METRIC STRIP   */}
      {/* ═══════════════════════════════════════════════ */}
      <PageHero
        variant="obsidian"
        title="Transactions"
        subtitle={`Unified financial ledger with dual-pipeline PDF statement OCR and 12-category classification (${aiStatus?.activeProvider === 'gemini' ? 'FinSight AI Engine' : 'Rule-Based Engine'}).`}
        actions={
          <>
            <button
              onClick={() => setShowAiKeyModal(true)}
              className="btn-outline"
              style={{ padding: '8px 16px', fontSize: 13 }}
            >
              <Sliders size={14} color="var(--text2)" />
              {aiStatus?.hasGeminiKey ? 'Model Configured' : 'Configure API Key'}
            </button>

            {txns.length > 0 && (
              <ProgressButton
                className="btn-outline"
                loading={reclassifying}
                onClick={handleReclassifyAll}
                idleLabel={<><RefreshCw size={14} /> Re-classify with AI</>}
                loadingLabel="AI Classifying…"
                style={{ padding: '8px 16px', fontSize: 13 }}
              />
            )}

            <button
              className="btn-primary"
              onClick={() => fileRef.current?.click()}
              style={{ padding: '10px 20px', fontSize: 13 }}
            >
              <Upload size={15} /> Upload Statement
            </button>
          </>
        }
      >
        {/* 4-COLUMN OPEN HAIRLINE KPI STRIP (12-Column Track, Staggered Reveal) */}
        {txns.length > 0 && (
          <div className="kpi-strip">
            <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 0 } as React.CSSProperties}>
              <p className="type-overline" style={{ margin: 0 }}>Total Records</p>
              <p className="type-metric" style={{ margin: '2px 0 0' }}>{txns.length}</p>
              <p className="type-caption" style={{ margin: '2px 0 0' }}>
                {filtered.length !== txns.length ? `${filtered.length} filtered` : 'Statement & manual entries'}
              </p>
            </div>

            <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 1 } as React.CSSProperties}>
              <p className="type-overline" style={{ margin: 0 }}>Total Inflow</p>
              <p className="type-metric" style={{ color: 'var(--green)', margin: '2px 0 0' }}>+{fmt(totalIncome)}</p>
              <p className="type-caption" style={{ margin: '2px 0 0' }}>
                {txns.filter(t => t.amount > 0).length} credit entries
              </p>
            </div>

            <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 2 } as React.CSSProperties}>
              <p className="type-overline" style={{ margin: 0 }}>Total Outflow</p>
              <p className="type-metric" style={{ color: 'var(--text)', margin: '2px 0 0' }}>-{fmt(totalExpense)}</p>
              <p className="type-caption" style={{ margin: '2px 0 0' }}>
                {txns.filter(t => t.amount < 0).length} debit expenses
              </p>
            </div>

            <div className="kpi-cell stagger-reveal" style={{ '--stagger-i': 3 } as React.CSSProperties}>
              <p className="type-overline" style={{ margin: 0 }}>Active Categories</p>
              <p className="type-metric" style={{ color: 'var(--text)', margin: '2px 0 0' }}>
                {new Set(txns.map(t => t.category)).size} / 12
              </p>
              <p className="type-caption" style={{ margin: '2px 0 0' }}>
                Exact FinSight taxonomy
              </p>
            </div>
          </div>
        )}
      </PageHero>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 1320, margin: '0 auto', width: '100%' }}>
      {/* AI Reclassifying live notification + skeleton preview */}
      {reclassifying && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-layer-2"
          style={{
            display: 'flex', flexDirection: 'column', gap: 14, padding: '16px 24px',
            fontSize: 13, color: 'var(--text)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Loader2 size={18} color="var(--pop)" style={{ animation: 'spin 1s linear infinite' }} />
            <div>
              <div style={{ fontWeight: 650, color: 'var(--text)' }}>Reclassifying Transactions (Background Queue)</div>
              <div style={{ fontSize: 12, color: 'var(--text2)' }}>{reclassifyMsg}</div>
            </div>
          </div>
          <SkeletonHandoff variant="table-rows" rows={3} />
        </motion.div>
      )}

      {/* Upload limit warning for Basic users */}
      {data.currentPlan === 'Basic' && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-layer-1"
          style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '16px 24px', fontSize: 13,
          }}
        >
          <span style={{ color: 'var(--text2)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <FileText size={15} color="var(--pop)" /> Statement Uploads: <strong>{data.statementUploadsCount || 0}/3</strong> processed on free plan.
          </span>
          {(data.statementUploadsCount || 0) >= 3 ? (
            <Link to="/premium" style={{ color: 'var(--pop)', fontWeight: 650, textDecoration: 'none' }}>
              Upgrade to Pro for Unlimited Uploads
            </Link>
          ) : (
            <span style={{ color: 'var(--text3)' }}>Basic plan limit</span>
          )}
        </motion.div>
      )}

      {/* ═══════════════════════════════════════════════ */}
      {/* UPLOAD & CONNECT 12-COLUMN GRID                */}
      {/* ═══════════════════════════════════════════════ */}
      <div className="grid-12" style={{ alignItems: 'stretch' }}>
        {/* PDF Upload zone */}
        <div
          className={`col-6 upload-zone ${dragOver ? 'drag-over' : ''}`}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => !parsing && fileRef.current?.click()}
          style={{
            margin: 0,
            cursor: parsing ? 'wait' : 'pointer',
            position: 'relative',
          }}
        >
          <input ref={fileRef} type="file" accept=".pdf,.csv,.xlsx,.xls" hidden onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />

          <div style={{
            position: 'absolute', top: 14, right: 16, display: 'flex', alignItems: 'center',
            gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text2)',
            background: 'var(--bg2)', padding: '3px 10px', borderRadius: 999,
            border: '1px solid var(--border)',
          }}>
            <CheckCircle2 size={11} color="var(--green)" /> Auto-Classification
          </div>

          {parsing ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '16px 0' }}>
              <div style={{ position: 'relative' }}>
                <Loader2 size={36} color="var(--pop)" style={{ animation: 'spin 1s linear infinite' }} />
              </div>
              <p style={{ fontSize: 15, fontWeight: 650, margin: 0 }}>Analyzing Bank Statement…</p>
              <p style={{ fontSize: 13, color: 'var(--text2)', textAlign: 'center', maxWidth: 360, margin: 0 }}>{parsingStage}</p>
            </motion.div>
          ) : (
            <>
              <div style={{
                width: 48, height: 48, borderRadius: 14, margin: '0 auto 12px',
                background: 'rgba(249, 115, 22, 0.1)', border: '1px solid rgba(249, 115, 22, 0.22)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Upload size={20} color="var(--pop)" />
              </div>
              <p style={{ fontSize: 15, fontWeight: 650, marginBottom: 6 }}>
                {dragOver ? 'Drop Statement Here' : 'Upload Bank Statement'}
              </p>
              <p style={{ fontSize: 12.5, color: 'var(--text2)', margin: '0 auto 14px', textAlign: 'center', maxWidth: 380 }}>
                Drop e-statement. Automated OCR & Pandas normalize merchant codes and match to your 12 ledger categories.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <span className="badge" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                  <FileText size={11} /> PDF Statements
                </span>
                <span className="badge" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                  <Layers size={11} /> CSV / Excel Spreadsheets
                </span>
                <span className="badge" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                  <ShieldCheck size={11} color="var(--green)" /> Encrypted PDF OK
                </span>
              </div>
            </>
          )}
        </div>

        {/* Bank Connect zone (Locked — Yet to be released) */}
        <div
          className="col-6 upload-zone upload-zone--locked"
          aria-disabled="true"
          style={{
            margin: 0,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          <div style={{
            position: 'absolute', top: 14, right: 16, display: 'flex', alignItems: 'center',
            gap: 5, fontSize: 12, fontWeight: 650, color: 'var(--text2)',
            background: 'var(--bg2)', padding: '3px 10px', borderRadius: 999,
            border: '1px solid var(--border)',
          }}>
            <Lock size={12} color="var(--pop)" /> Locked
          </div>

          <div style={{
            position: 'relative',
            width: 48, height: 48, borderRadius: 14, margin: '0 auto 12px',
            background: 'var(--bg2)', border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Landmark size={20} color="var(--text3)" />
            <span style={{
              position: 'absolute', right: -5, bottom: -5,
              width: 20, height: 20, borderRadius: '50%',
              background: 'var(--bg)', border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Lock size={11} color="var(--pop)" />
            </span>
          </div>
          <p style={{ fontSize: 15, fontWeight: 650, marginBottom: 6, color: 'var(--text2)' }}>
            Direct Bank Aggregator Sync
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--text3)', margin: '0 auto 12px', textAlign: 'center', maxWidth: 380 }}>
            Connect via RBI-regulated Account Aggregator (Setu) for instant, read-only transaction feeds.
          </p>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 7,
            padding: '7px 14px', borderRadius: 10,
            background: 'rgba(249, 115, 22, 0.08)',
            border: '1px solid rgba(249, 115, 22, 0.24)',
            color: 'var(--text2)', fontSize: 12, fontWeight: 600,
          }}>
            <Lock size={13} color="var(--pop)" style={{ flexShrink: 0 }} />
            <span>Feature yet to be released — use statement upload for now</span>
          </div>
        </div>
      </div>

      {/* Parse success notification */}
      {parseResult && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.25)',
            borderRadius: 'var(--radius)', padding: '14px 20px', fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <CheckCircle2 size={20} color="var(--green)" />
            <span>
              <strong>Successfully imported {parseResult.count} transactions</strong> ({parseResult.range})
              {parseResult.closingBalanceApplied !== undefined && (
                <span style={{ marginLeft: 12, color: 'var(--green)', fontWeight: 650 }}>
                  Dashboard Balance synced to <strong>{fmt(parseResult.closingBalanceApplied)}</strong>
                </span>
              )}
              {parseResult.provider && (
                <span style={{ marginLeft: 12, color: 'var(--text2)' }}>
                  Classified via <strong>{parseResult.provider}</strong>
                </span>
              )}
            </span>
          </div>
          <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setParseResult(null)}>
            Dismiss
          </button>
        </motion.div>
      )}

      {/* Parse error notification */}
      {parseError && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
            borderRadius: 'var(--radius)', padding: '14px 20px', fontSize: 13, color: 'var(--red)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AlertCircle size={20} />
            <span>{parseError}</span>
          </div>
          <button className="btn-ghost" style={{ padding: '4px 10px', fontSize: 12, color: 'var(--text)' }} onClick={() => setParseError('')}>
            Dismiss
          </button>
        </motion.div>
      )}

      {/* Smart Banner if generic or legacy transactions are present */}
      {txns.some(t => /^(upi|upi transfer|imps|neft|rtgs|transfer|bank upi transfer)$/i.test((t.description || '').trim())) && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            fontSize: 13,
            color: 'var(--text)',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: 'var(--bg2)',
              border: '1px solid var(--border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--green)', flexShrink: 0,
            }}>
              <CheckCircle2 size={18} />
            </div>
            <div>
              <strong style={{ color: 'var(--text)', fontSize: 13.5 }}>Automated Statement Categorization Active</strong>
              <p style={{ margin: '3px 0 0', color: 'var(--text2)', fontSize: 12.5, lineHeight: 1.4 }}>
                Ledger records have been matched against standard merchant descriptors. You can re-upload or import additional spreadsheets anytime.
              </p>
            </div>
          </div>
          <button
            className="btn-outline"
            onClick={() => fileRef.current?.click()}
            style={{ padding: '8px 18px', fontSize: 12.5, flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 10 }}
          >
            <Upload size={13} /> Re-upload Statement
          </button>
        </motion.div>
      )}

      {/* ═══════════════════════════════════════════════ */}
      {/* MAIN TRANSACTIONS CARD — MODERN CSS GRID       */}
      {/* ═══════════════════════════════════════════════ */}
      {txns.length > 0 && (
        <div className="tx-grid-card">
          {/* Controls Bar */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
            padding: '16px 24px',
            borderBottom: '1px solid var(--border)',
            borderTopLeftRadius: 'var(--radius-lg)',
            borderTopRightRadius: 'var(--radius-lg)',
            background: 'rgba(218, 228, 248, 0.02)',
          }}>
            {/* Search Expand */}
            <div style={{ flex: '1 1 240px', minWidth: 0 }}>
              <ExpandingSearch
                value={search}
                onChange={v => { setSearch(v); setPage(0); }}
                placeholder="Search merchant, notes, category…"
                ariaLabel="Search transactions"
                collapsedWidth={230}
                expandedWidth={390}
              />
            </div>

            {/* Right Controls: Sort & Items per page */}
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Sort Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text2)' }}>
                <span style={{ color: 'var(--text3)' }}>Sort:</span>
                <button
                  className="btn-ghost"
                  onClick={() => toggleSort('date')}
                  style={{
                    padding: '5px 10px', fontSize: 12, borderRadius: 8,
                    background: sortBy === 'date' ? 'rgba(249, 115, 22, 0.14)' : 'transparent',
                    color: sortBy === 'date' ? 'var(--pop)' : 'var(--text2)',
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                  }}
                >
                  Date {sortBy === 'date' && (sortDir === 'desc' ? '↓' : '↑')}
                </button>
                <button
                  className="btn-ghost"
                  onClick={() => toggleSort('amount')}
                  style={{
                    padding: '5px 10px', fontSize: 12, borderRadius: 8,
                    background: sortBy === 'amount' ? 'rgba(249, 115, 22, 0.14)' : 'transparent',
                    color: sortBy === 'amount' ? 'var(--pop)' : 'var(--text2)',
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                  }}
                >
                  Amount {sortBy === 'amount' && (sortDir === 'desc' ? '↓' : '↑')}
                </button>
              </div>

              {/* Rows Per Page */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text3)', borderLeft: '1px solid var(--border)', paddingLeft: 12 }}>
                <span>Show:</span>
                {[25, 50, 100].map(cnt => (
                  <button
                    key={cnt}
                    onClick={() => { setPerPage(cnt); setPage(0); }}
                    style={{
                      padding: '4px 8px', fontSize: 11.5, borderRadius: 6, border: 'none',
                      background: perPage === cnt ? 'var(--pop)' : 'transparent',
                      color: perPage === cnt ? '#fff' : 'var(--text3)',
                      cursor: 'pointer', fontWeight: 600,
                    }}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Category Filter Chips */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            padding: '12px 24px',
            borderBottom: '1px solid var(--border)',
            alignItems: 'center',
            background: 'var(--bg2)',
          }}>
            <button
              onClick={() => { setCatFilter('all'); setPage(0); }}
              style={{
                padding: '6px 14px', fontSize: 12, borderRadius: 20, border: '1px solid',
                borderColor: catFilter === 'all' ? 'var(--pop)' : 'var(--border)',
                background: catFilter === 'all' ? 'linear-gradient(135deg, #ff6b35, #ea580c)' : 'transparent',
                color: catFilter === 'all' ? '#fff' : 'var(--text2)',
                cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 650,
                boxShadow: catFilter === 'all' ? '0 2px 10px rgba(255,107,53,0.35)' : 'none',
                whiteSpace: 'nowrap',
              }}
            >
              All ({txns.length})
            </button>

            {CATEGORIES.map(cat => {
              const count = txns.filter(t => t.category === cat).length;
              if (count === 0) return null;
              const isSelected = catFilter === cat;
              const cfg = CATEGORY_CONFIG[cat];
              return (
                <button
                  key={cat}
                  onClick={() => { setCatFilter(isSelected ? 'all' : cat); setPage(0); }}
                  style={{
                    padding: '5px 12px', fontSize: 12, borderRadius: 20, border: '1px solid',
                    borderColor: isSelected ? cfg.color : 'var(--border)',
                    background: isSelected ? cfg.bg : 'transparent',
                    color: isSelected ? cfg.color : 'var(--text2)',
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                    fontWeight: isSelected ? 700 : 500,
                    boxShadow: isSelected ? `0 2px 12px ${cfg.color}35` : 'none',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <CategoryIcon category={cat} size={14} color={cfg.color} />
                  <span>{cat}</span>
                  <span style={{
                    fontSize: 10.5,
                    padding: '1px 6px',
                    borderRadius: 10,
                    background: isSelected ? cfg.color : 'rgba(255,255,255,0.06)',
                    color: isSelected ? '#fff' : 'var(--text3)',
                  }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* CSS Grid Header */}
          <div className="tx-grid-header">
            <div
              style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={() => toggleSort('date')}
              title="Sort by date"
            >
              Date
              <ArrowUpDown size={12} style={{ opacity: sortBy === 'date' ? 1 : 0.4 }} />
            </div>

            <div>Merchant / Description</div>

            <div
              style={{
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 6,
              }}
              onClick={() => toggleSort('amount')}
              title="Sort by amount"
            >
              Amount
              <ArrowUpDown size={12} style={{ opacity: sortBy === 'amount' ? 1 : 0.4 }} />
            </div>

            <div>FinSight Category</div>

            <div style={{ textAlign: 'right' }}>Actions</div>
          </div>

          {/* CSS Grid Data Rows */}
          <div className="tx-grid-rows-body" style={{ display: 'flex', flexDirection: 'column' }}>
            {paged.length === 0 ? (
              <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text3)' }}>
                <Search size={32} style={{ opacity: 0.3, marginBottom: 12 }} />
                <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>No matching transactions found</p>
                <p style={{ fontSize: 13 }}>Try adjusting your search query or selecting a different category filter.</p>
                <button
                  className="btn-ghost"
                  onClick={() => { setSearch(''); setCatFilter('all'); }}
                  style={{ marginTop: 12, fontSize: 12 }}
                >
                  Clear all filters
                </button>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {paged.map(tx => {
                  const cfg = CATEGORY_CONFIG[tx.category] || CATEGORY_CONFIG['Other'];
                  const { title, subtitle } = formatTransactionDisplay(tx);
                  const isCredit = tx.amount > 0;
                  const removeTx = () => {
                    deleteTransaction(tx.id);
                    pushToast('Entry Removed', `${title} collapsed from ledger.`, 'info');
                  };

                  return (
                    <SwipeableRow
                      key={tx.id}
                      onDelete={removeTx}
                      deleteLabel="Delete"
                      elevated={editingCat === tx.id}
                    >
                      <div className="tx-grid-row">
                    {/* Column 1: Date */}
                    <div className="tx-grid-col-date">
                      <span style={{ fontWeight: 650, fontSize: 13, color: 'var(--text)' }}>
                        {new Date(tx.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                        {new Date(tx.date).toLocaleDateString('en-IN', { year: 'numeric' })}
                      </span>
                    </div>

                    {/* Column 2: Merchant & Description (Click to Shared-Element Morph Inspect) */}
                    <motion.div
                      layoutId={`tx-morph-${tx.id}`}
                      className="tx-grid-col-merchant"
                      onClick={() => setInspectedTx(tx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectedTx(tx);
                        }
                      }}
                      title="Inspect transaction record"
                      style={{ cursor: 'pointer', borderRadius: 10 }}
                    >
                      <div
                        className="tx-grid-merchant-icon"
                        style={{
                          background: cfg.bg,
                          color: cfg.color,
                          borderColor: cfg.color + '30',
                        }}
                      >
                        <CategoryIcon category={tx.category} size={18} color={cfg.color} />
                      </div>

                      <div className="tx-grid-merchant-details">
                        <div className="tx-grid-merchant-title">
                          <span title={tx.description}>{title}</span>
                          {tx.isRecurring && (
                            <span style={{
                              fontSize: 10,
                              fontWeight: 650,
                              color: 'var(--amber)',
                              background: 'rgba(240,180,41,0.12)',
                              padding: '2px 7px',
                              borderRadius: 6,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              flexShrink: 0,
                            }}>
                              <RefreshCw size={10} /> Recurring
                            </span>
                          )}
                        </div>
                        {subtitle && (
                          <div className="tx-grid-merchant-sub" title={subtitle}>
                            {subtitle}
                          </div>
                        )}
                      </div>
                    </motion.div>

                    {/* Column 3: Amount */}
                    <div className="tx-grid-col-amount">
                      <span
                        className="tx-grid-amount-val"
                        style={{ color: isCredit ? 'var(--green)' : 'var(--text)' }}
                      >
                        {isCredit ? '+' : ''}{fmt(tx.amount)}
                      </span>
                      <span
                        className="tx-grid-amount-badge"
                        style={{ color: isCredit ? 'var(--green)' : 'var(--text3)' }}
                      >
                        {isCredit ? 'Credit' : 'Debit'}
                      </span>
                    </div>

                    {/* Column 4: Category */}
                    <div className="tx-grid-col-category">
                      <span
                        className="cat-badge"
                        style={{
                          background: cfg.bg,
                          color: cfg.color,
                          border: `1px solid ${cfg.color}35`,
                          padding: '5px 12px',
                          fontSize: 12,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          borderRadius: 20,
                          cursor: 'pointer',
                          maxWidth: '100%',
                        }}
                        onClick={() => setEditingCat(editingCat === tx.id ? null : tx.id)}
                      >
                        <CategoryIcon category={tx.category} size={13} color={cfg.color} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{tx.category}</span>
                        <ChevronDown size={12} style={{ flexShrink: 0 }} />
                      </span>

                      <AnimatePresence>
                        {editingCat === tx.id && (
                          <motion.div
                            className="cat-dropdown"
                            initial={{ opacity: 0, scale: 0.9, y: -4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: -4 }}
                            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                            style={{ zIndex: 50, transformOrigin: 'top left' }}
                          >
                            {CATEGORIES.map((cat, idx) => (
                              <motion.button
                                key={cat}
                                initial={{ opacity: 0, x: -4 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: Math.min(idx * 0.014, 0.14), duration: 0.14 }}
                                onClick={() => {
                                  updateTransaction(tx.id, { category: cat });
                                  setEditingCat(null);
                                }}
                                style={{
                                  fontWeight: tx.category === cat ? 700 : 500,
                                  color: tx.category === cat ? 'var(--pop)' : 'var(--text)',
                                }}
                              >
                                <CategoryIcon category={cat} size={13} color={CATEGORY_CONFIG[cat].color} />
                                {cat}
                                {tx.category === cat && <Check size={14} style={{ marginLeft: 'auto' }} />}
                              </motion.button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Column 5: Action */}
                    <div className="tx-grid-col-actions">
                      <button
                        className="tx-grid-del-btn"
                        title="Delete transaction"
                        onClick={removeTx}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                    </SwipeableRow>
                  );
                })}
              </AnimatePresence>
            )}
          </div>

          {/* Pagination Grid Bar */}
          {totalPages > 1 && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 24px',
              borderTop: '1px solid var(--border)',
              borderBottomLeftRadius: 'var(--radius-lg)',
              borderBottomRightRadius: 'var(--radius-lg)',
              fontSize: 13,
              background: 'rgba(255, 255, 255, 0.01)',
              flexWrap: 'wrap',
              gap: 12,
            }}>
              <span style={{ color: 'var(--text2)' }}>
                Showing <strong>{page * perPage + 1}–{Math.min((page + 1) * perPage, filtered.length)}</strong> of <strong>{filtered.length}</strong> transactions
              </span>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  className="btn-ghost"
                  disabled={page === 0}
                  onClick={() => setPage(p => p - 1)}
                  style={{
                    padding: '6px 12px',
                    fontSize: 12.5,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <ChevronLeft size={14} /> Prev
                </button>

                <span style={{ fontSize: 12.5, color: 'var(--text3)', padding: '0 6px' }}>
                  Page <strong>{page + 1}</strong> of <strong>{totalPages}</strong>
                </span>

                <button
                  className="btn-ghost"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage(p => p + 1)}
                  style={{
                    padding: '6px 12px',
                    fontSize: 12.5,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {txns.length === 0 && !parsing && !parseResult && (
        <div className="panel" style={{ padding: '60px 32px', textAlign: 'center' }}>
          <div style={{
            width: 64, height: 64, borderRadius: 20,
            background: 'rgba(249, 115, 22, 0.1)',
            border: '1px solid rgba(249, 115, 22, 0.22)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
          }}>
            <FileText size={32} color="var(--pop)" />
          </div>
          <p style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>No transactions recorded yet</p>
          <p style={{ fontSize: 14, color: 'var(--text2)', maxWidth: 480, margin: '0 auto 24px', lineHeight: 1.6 }}>
            Upload your bank statement PDF above. FinSight will extract transactions and classify them into your 12 exact categories.
          </p>
          <button className="btn-primary" onClick={() => fileRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Upload size={16} /> Upload First Statement
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════ */}
      {/* AI EXTRACTION & CLASSIFICATION REVIEW MODAL    */}
      {/* ═══════════════════════════════════════════════ */}
      <AnimatePresence>
        {showAiReview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed', inset: 0,
              background: 'rgba(0,0,0,0.75)',
              backdropFilter: 'blur(8px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              zIndex: 300, padding: 20,
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              className="panel"
              style={{
                maxWidth: 960, width: '100%', maxHeight: '90svh',
                display: 'flex', flexDirection: 'column', padding: 0,
                border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-studio)',
                overflow: 'hidden',
                background: 'var(--surface)',
              }}
            >
              {/* Modal Header */}
              <div style={{
                padding: '20px 24px',
                borderBottom: '1px solid var(--border)',
                background: 'var(--bg2)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: 'var(--surface)', border: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)',
                  }}>
                    <FileText size={20} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--text)' }}>Statement Review & Ledger Staging</h2>
                      <span style={{
                        fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                        background: 'var(--surface)',
                        color: 'var(--text2)',
                        border: '1px solid var(--border)',
                      }}>
                        {aiReviewMeta?.provider === 'gemini'
                          ? 'Gemini 2.5 Categorized'
                          : aiReviewMeta?.provider === 'pandas'
                            ? 'Spreadsheet Parsed'
                            : 'Rules Engine'}
                      </span>
                    </div>
                    <p style={{ fontSize: 12.5, color: 'var(--text2)', margin: '2px 0 0' }}>
                      Review normalized merchant names and category allocations before importing to your ledger.
                    </p>
                  </div>
                </div>

                <button
                  className="btn-ghost"
                  onClick={() => setShowAiReview(false)}
                  style={{ padding: 6, borderRadius: '50%' }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Summary Metrics Bar */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: detectedClosingBalance !== undefined ? 'repeat(auto-fit, minmax(150px, 1fr))' : 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12,
                padding: '16px 24px', background: 'rgba(0,0,0,0.2)', borderBottom: '1px solid var(--border)',
              }}>
                <div>
                  <p style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', fontWeight: 600 }}>Transactions Found</p>
                  <p className="type-metric" style={{ margin: '2px 0 0' }}>
                    {stagedTransactions.filter(t => t.selected).length} of {stagedTransactions.length} Selected
                  </p>
                </div>
                <div>
                  <p style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', fontWeight: 600 }}>Total Inflow (Credits)</p>
                  <p className="type-metric" style={{ color: 'var(--green)', margin: '2px 0 0' }}>
                    +{fmt(stagedTransactions.filter(t => t.selected && t.amount > 0).reduce((s, t) => s + t.amount, 0))}
                  </p>
                </div>
                <div>
                  <p style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', fontWeight: 600 }}>Total Outflow (Debits)</p>
                  <p className="type-metric" style={{ color: 'var(--text)', margin: '2px 0 0' }}>
                    -{fmt(stagedTransactions.filter(t => t.selected && t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0))}
                  </p>
                </div>
                <div>
                  <p style={{ fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', fontWeight: 600 }}>Categories Identified</p>
                  <p className="type-metric" style={{ color: 'var(--purple)', margin: '2px 0 0' }}>
                    {new Set(stagedTransactions.filter(t => t.selected).map(t => t.category)).size} Categories
                  </p>
                </div>
                {detectedClosingBalance !== undefined && (
                  <div style={{
                    background: 'rgba(52,211,153,0.08)',
                    borderRadius: 8,
                    padding: '6px 12px',
                    border: '1px solid rgba(52,211,153,0.25)',
                  }}>
                    <p style={{ fontSize: 11, color: 'var(--green)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em', margin: 0 }}>
                      Closing Balance
                    </p>
                    <p className="type-metric" style={{ color: 'var(--green)', margin: '2px 0 0' }}>
                      {fmt(detectedClosingBalance)}
                    </p>
                  </div>
                )}
              </div>

              {/* Closing Balance Sync Prompt Banner */}
              {detectedClosingBalance !== undefined && (
                <div style={{
                  padding: '12px 24px',
                  background: 'linear-gradient(90deg, rgba(34,197,94,0.12), rgba(59,130,246,0.12))',
                  borderBottom: '1px solid rgba(34,197,94,0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexWrap: 'wrap',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: 'rgba(34,197,94,0.2)', border: '1px solid rgba(34,197,94,0.4)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
                    }}>
                      🏦
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Statement Closing Balance Detected
                        </span>
                        <span style={{
                          fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 10,
                          background: 'rgba(34,197,94,0.2)', color: 'var(--green)', border: '1px solid rgba(34,197,94,0.4)',
                        }}>
                          Ending Balance
                        </span>
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--green)', letterSpacing: '-0.02em', margin: '2px 0 0' }}>
                        {fmt(detectedClosingBalance)}
                      </div>
                      <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--text2)' }}>
                        Extracted from your bank statement's closing balance / latest transaction. Can be automatically set as your current Dashboard Total Balance.
                      </p>
                    </div>
                  </div>

                  <label style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 14px',
                    borderRadius: 10,
                    background: syncClosingBalance ? 'rgba(34,197,94,0.18)' : 'var(--bg2)',
                    border: syncClosingBalance ? '1px solid rgba(34,197,94,0.45)' : '1px solid var(--border)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}>
                    <input
                      type="checkbox"
                      checked={syncClosingBalance}
                      onChange={e => setSyncClosingBalance(e.target.checked)}
                      style={{ cursor: 'pointer', accentColor: '#22c55e', width: 16, height: 16 }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--text)' }}>
                      Set Dashboard Balance to {fmt(detectedClosingBalance)}
                    </span>
                  </label>
                </div>
              )}

              {/* Category distribution pill row */}
              <div style={{
                padding: '10px 24px', display: 'flex', flexWrap: 'wrap', gap: 6,
                borderBottom: '1px solid var(--border)', background: 'var(--bg2)',
                alignItems: 'center', fontSize: 11,
              }}>
                <span style={{ color: 'var(--text3)', fontWeight: 600, marginRight: 4 }}>Categorized:</span>
                {CATEGORIES.map(cat => {
                  const count = stagedTransactions.filter(t => t.category === cat).length;
                  if (count === 0) return null;
                  const cfg = CATEGORY_CONFIG[cat];
                  return (
                    <span
                      key={cat}
                      style={{
                        padding: '3px 8px', borderRadius: 12, background: cfg.bg,
                        color: cfg.color, border: '1px solid', borderColor: cfg.color + '40',
                        display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap',
                      }}
                    >
                      <CategoryIcon category={cat} size={12} color={cfg.color} />
                      <span>{cat}: <strong>{count}</strong></span>
                    </span>
                  );
                })}
              </div>

              {/* Staged Transactions Table */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '0 24px' }}>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 2 }}>
                      <th style={{ width: 40, textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={stagedTransactions.every(t => t.selected)}
                          onChange={e => {
                            const checked = e.target.checked;
                            setStagedTransactions(st => st.map(t => ({ ...t, selected: checked })));
                          }}
                          style={{ cursor: 'pointer' }}
                        />
                      </th>
                      <th style={{ width: 110 }}>Date</th>
                      <th>AI Cleaned Merchant</th>
                      <th style={{ width: 130 }}>Amount</th>
                      <th style={{ width: 190 }}>Exact Category Match</th>
                      <th style={{ width: 90, textAlign: 'right' }}>Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stagedTransactions.map(t => {
                      const cfg = CATEGORY_CONFIG[t.category] || CATEGORY_CONFIG['Other'];
                      return (
                        <tr key={t.id} style={{ opacity: t.selected ? 1 : 0.45 }}>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={t.selected}
                              onChange={e => {
                                const checked = e.target.checked;
                                setStagedTransactions(st => st.map(item => item.id === t.id ? { ...item, selected: checked } : item));
                              }}
                              style={{ cursor: 'pointer' }}
                            />
                          </td>
                          <td style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text2)', whiteSpace: 'nowrap', fontSize: 13 }}>
                            {t.date}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>
                              {t.cleanMerchant}
                              {t.isRecurring && (
                                <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--amber)', fontWeight: 650, background: 'rgba(240,180,41,0.1)', padding: '1px 6px', borderRadius: 8 }}>
                                  🔁 Sub
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text3)', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.rawDescription}>
                              {t.rawDescription}
                            </div>
                          </td>
                          <td className="type-amount" style={{ color: t.amount >= 0 ? 'var(--green)' : 'var(--text)' }}>
                            <div>{t.amount >= 0 ? '+' : ''}{fmt(t.amount)}</div>
                            {t.balance !== undefined && (
                              <div className="type-amount" style={{ fontWeight: 500, color: 'var(--text3)', marginTop: 1 }}>
                                Bal: {fmt(t.balance)}
                              </div>
                            )}
                          </td>
                          <td style={{ position: 'relative' }}>
                            <span
                              className="cat-badge"
                              style={{ background: cfg.bg, color: cfg.color, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                              onClick={() => setEditingStagedCat(editingStagedCat === t.id ? null : t.id)}
                            >
                              <CategoryIcon category={t.category} size={12} color={cfg.color} />
                              <span>{t.category}</span>
                              <ChevronDown size={11} />
                            </span>

                            <AnimatePresence>
                              {editingStagedCat === t.id && (
                                <motion.div
                                  className="cat-dropdown"
                                  initial={{ opacity: 0, scale: 0.9, y: -4 }}
                                  animate={{ opacity: 1, scale: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.9, y: -4 }}
                                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                                  style={{ zIndex: 20, position: 'absolute', top: 32, left: 0, transformOrigin: 'top left' }}
                                >
                                  {CATEGORIES.map((cat, idx) => (
                                    <motion.button
                                      key={cat}
                                      initial={{ opacity: 0, x: -4 }}
                                      animate={{ opacity: 1, x: 0 }}
                                      transition={{ delay: Math.min(idx * 0.014, 0.14), duration: 0.14 }}
                                      onClick={() => {
                                        setStagedTransactions(st => st.map(item => item.id === t.id ? { ...item, category: cat } : item));
                                        setEditingStagedCat(null);
                                      }}
                                    >
                                      <CategoryIcon category={cat} size={13} color={CATEGORY_CONFIG[cat].color} />
                                      <span>{cat}</span>
                                    </motion.button>
                                  ))}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </td>
                          <td className="type-amount" style={{ textAlign: 'right' }}>
                            <span style={{
                              color: t.confidence >= 0.9 ? 'var(--green)' : t.confidence >= 0.7 ? 'var(--amber)' : 'var(--text3)',
                            }}>
                              {Math.round(t.confidence * 100)}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Modal Footer */}
              <div style={{
                padding: '16px 24px', borderTop: '1px solid var(--border)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                background: 'var(--surface)', flexWrap: 'wrap', gap: 12,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 13, color: 'var(--text2)' }}>
                    Selected <strong>{stagedTransactions.filter(t => t.selected).length}</strong> of {stagedTransactions.length} transactions
                  </div>
                  {txns.length > 0 && (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text)', cursor: 'pointer', background: 'var(--bg2)', padding: '5px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
                      <input
                        type="checkbox"
                        checked={replaceExisting}
                        onChange={e => setReplaceExisting(e.target.checked)}
                        style={{ cursor: 'pointer', accentColor: 'var(--pop)' }}
                      />
                      <span style={{ fontWeight: 600 }}>Clean-replace old records ({txns.length} previous)</span>
                    </label>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    className="btn-ghost"
                    onClick={() => {
                      setShowAiReview(false);
                      setStagedTransactions([]);
                    }}
                    style={{ padding: '8px 18px', fontSize: 13 }}
                  >
                    Discard
                  </button>
                  <button
                    className="btn-primary"
                    onClick={handleApproveAiTransactions}
                    disabled={stagedTransactions.filter(t => t.selected).length === 0}
                    style={{
                      padding: '10px 24px', fontSize: 13,
                      display: 'flex', alignItems: 'center', gap: 8,
                    }}
                  >
                    <CheckCircle2 size={16} />
                    Approve & Import to Ledger ({stagedTransactions.filter(t => t.selected).length})
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Password modal for encrypted PDFs */}
      <AnimatePresence>
        {needsPassword && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200 }}
            onClick={() => { setNeedsPassword(false); setPendingFile(null); setPdfPassword(''); setPasswordError(''); }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="panel"
              onClick={e => e.stopPropagation()}
              style={{ width: 420, maxWidth: '90vw', padding: 28 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(129,140,248,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lock size={22} color="var(--purple)" />
                </div>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>Password Protected PDF</h3>
                  <p style={{ fontSize: 13, color: 'var(--text2)', margin: '2px 0 0' }}>Enter password to decrypt your statement</p>
                </div>
              </div>

              <form onSubmit={handlePasswordSubmit}>
                <div style={{ position: 'relative', marginBottom: 12 }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    placeholder="Enter PDF password"
                    value={pdfPassword}
                    onChange={e => setPdfPassword(e.target.value)}
                    autoFocus
                    style={{ paddingRight: 40 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(s => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)' }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {passwordError && (
                  <p style={{ fontSize: 12, color: 'var(--red)', marginBottom: 12 }}>{passwordError}</p>
                )}

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => { setNeedsPassword(false); setPendingFile(null); setPdfPassword(''); setPasswordError(''); }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={!pdfPassword.trim()}>
                    Unlock & Parse with AI
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════════════ */}
      {/* GOOGLE GEMINI AI KEY MODAL                     */}
      {/* ═══════════════════════════════════════════════ */}
      <AnimatePresence>
        {showAiKeyModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)',
              backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center',
              justifyContent: 'center', zIndex: 210, padding: 16,
            }}
            onClick={() => !testingKey && setShowAiKeyModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="panel"
              onClick={e => e.stopPropagation()}
              style={{
                width: 520, maxWidth: '95vw', padding: 28,
                background: 'var(--surface)', border: '1px solid var(--border)',
                boxShadow: 'var(--shadow-studio)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 12,
                    background: 'var(--bg2)',
                    border: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)',
                  }}>
                    <Sliders size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Google Gemini 2.5 Configuration</h3>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text3)' }}>
                      Automated statement OCR and 12-category transaction classifier
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => !testingKey && setShowAiKeyModal(false)}
                  aria-label="Close Gemini configuration modal"
                  style={{ background: 'transparent', border: 'none', color: 'var(--text3)', cursor: 'pointer', padding: 4 }}
                >
                  <X size={18} />
                </button>
              </div>

              <p style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.55, margin: '0 0 16px' }}>
                FinSight uses Google’s multimodal <strong>Gemini 2.5 Flash</strong> to read complex bank statement text lines, identify true merchants and UPI beneficiaries, and automatically classify expenditures into 12 precise categories.
              </p>

              <div style={{
                background: 'rgba(129,140,248,0.08)', border: '1px solid rgba(129,140,248,0.2)',
                borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 12.5, color: 'var(--text2)',
              }}>
                <div style={{ fontWeight: 650, color: 'var(--purple)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <ShieldCheck size={14} /> Free Google AI Studio Key
                </div>
                You can generate a free Gemini API key in 10 seconds with your Google account at{' '}
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--purple)', fontWeight: 650, textDecoration: 'underline' }}
                >
                  Google AI Studio →
                </a>
              </div>

              {keyModalError && (
                <div style={{
                  padding: '12px 16px', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)',
                  borderRadius: 8, color: 'var(--red)', fontSize: 12, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{keyModalError}</span>
                </div>
              )}

              {keyModalSuccess && (
                <div style={{
                  padding: '12px 16px', background: 'rgba(21,128,61,0.08)', border: '1px solid rgba(21,128,61,0.25)',
                  borderRadius: 8, color: 'var(--green)', fontSize: 12, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                  <span>{keyModalSuccess}</span>
                </div>
              )}

              <div style={{ marginBottom: 24 }}>
                <label className="type-caption" style={{ display: 'block', fontWeight: 600, color: 'var(--text2)', marginBottom: 8 }}>
                  Paste Google Gemini API Key:
                </label>
                <input
                  type="password"
                  className="mono"
                  placeholder="AIzaSy..."
                  value={inputApiKey}
                  onChange={e => setInputApiKey(e.target.value)}
                  style={{
                    width: '100%', padding: '12px 16px', fontSize: 13, borderRadius: 8,
                    background: 'var(--bg3)', border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowAiKeyModal(false)}
                  disabled={testingKey}
                  style={{ padding: '8px 16px', fontSize: 13 }}
                >
                  Cancel
                </button>
                <ProgressButton
                  type="button"
                  loading={testingKey}
                  onClick={handleSaveGeminiKey}
                  disabled={!inputApiKey.trim()}
                  idleLabel={<><CheckCircle2 size={15} /> Save & Validate Key</>}
                  loadingLabel="Validating API Key…"
                  className="btn-primary"
                  style={{ padding: '8px 20px', fontSize: 13 }}
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shared-Element Morph Forensic Transaction Inspector */}
      <AnimatePresence>
        {inspectedTx && (() => {
          const cfg = CATEGORY_CONFIG[inspectedTx.category] || CATEGORY_CONFIG['Other'];
          const { title, subtitle } = formatTransactionDisplay(inspectedTx);
          const isCredit = inspectedTx.amount > 0;
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setInspectedTx(null)}
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(2, 5, 16, 0.72)',
                backdropFilter: 'blur(8px)',
                zIndex: 10020,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20,
              }}
            >
              <motion.div
                layoutId={`tx-morph-${inspectedTx.id}`}
                onClick={e => e.stopPropagation()}
                className="glass-layer-3"
                style={{
                  width: 'min(480px, 100%)',
                  padding: 28,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 18,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 14,
                        background: cfg.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: `1px solid ${cfg.color}40`,
                      }}
                    >
                      <CategoryIcon category={inspectedTx.category} size={22} color={cfg.color} />
                    </div>
                    <div>
                      <h3 className="type-h3">{title}</h3>
                      <p className="type-caption" style={{ marginTop: 2 }}>{inspectedTx.date}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    aria-label="Close forensic inspector"
                    onClick={() => setInspectedTx(null)}
                    style={{ padding: 6 }}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div style={{ padding: '14px 16px', borderRadius: 12, background: 'var(--bg2)', border: '1px solid var(--border)' }}>
                  <div className="type-overline" style={{ marginBottom: 4 }}>Transaction Amount</div>
                  <div className="type-metric" style={{ color: isCredit ? 'var(--green)' : 'var(--text)' }}>
                    {isCredit ? '+' : ''}{fmt(inspectedTx.amount)}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span className="type-overline">Raw Bank Narration</span>
                  <code className="mono" style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg3)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text2)', wordBreak: 'break-word' }}>
                    {inspectedTx.description}
                  </code>
                  {subtitle && <span className="type-caption">{subtitle}</span>}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  <span className="badge" style={{ background: cfg.bg, color: cfg.color }}>{inspectedTx.category}</span>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ borderColor: 'rgba(248, 113, 113, 0.4)', color: 'var(--red)', padding: '8px 16px', fontSize: 12.5 }}
                    onClick={() => {
                      deleteTransaction(inspectedTx.id);
                      pushToast('Entry Removed', `${title} folded from ledger.`, 'info');
                      setInspectedTx(null);
                    }}
                  >
                    <Trash2 size={14} /> Delete Record
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
      </div>
    </div>
  );
}
