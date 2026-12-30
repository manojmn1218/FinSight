import { Router, Response } from 'express';
import { db } from '../config/db';
import { authenticateToken, type AuthenticatedRequest } from '../middleware/auth';
import { getParamString } from '../utils/helpers';
import type { UserDocument } from '../types';

const router = Router();

// GET /api/transactions (supports optional ?page=1&limit=50 pagination)
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const rawPage = Number(req.query.page);
    const rawLimit = Number(req.query.limit);
    const usePagination = Number.isFinite(rawPage) || Number.isFinite(rawLimit);

    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;

    let transactions;
    let total: number;

    if (usePagination) {
      const paged = await db.getTransactionsPaginated(userEmail, page, limit);
      transactions = paged.transactions;
      total = paged.total;
    } else {
      transactions = await db.getTransactions(userEmail);
      total = transactions.length;
    }

    // Auto-enrich any transactions missing balance if rawDescription contains running balance
    const enriched = transactions.map(t => {
      if (t.balance == null) {
        const raw = t.rawDescription || t.description || '';
        const m = raw.match(/[\d,]+\.\d{2}/g);
        if (m && m.length >= 2) {
          const val = parseFloat(m[m.length - 1].replace(/,/g, ''));
          if (!isNaN(val) && val >= 0) {
            return { ...t, balance: Math.round(val * 100) / 100 };
          }
        }
      }
      return t;
    });

    // Auto-heal user.totalBalance if 0 or unset (on initial/unpaginated fetch)
    if (!usePagination || page === 1) {
      const currentUser = await db.findUserByEmail(userEmail);
      if (currentUser && (!currentUser.totalBalance || currentUser.totalBalance === 0)) {
        const sorted = [...enriched].sort((a, b) => a.date.localeCompare(b.date));
        const latest = [...sorted].reverse().find(t => t.balance != null);
        if (latest?.balance != null) {
          await db.updateUser(userEmail, { totalBalance: latest.balance });
        }
      }
    }

    const effectiveLimit = usePagination ? limit : Math.max(total, 1);
    const totalPages = usePagination ? Math.max(1, Math.ceil(total / effectiveLimit)) : 1;

    return res.json({
      transactions: enriched,
      pagination: {
        page: usePagination ? page : 1,
        limit: usePagination ? limit : total,
        total,
        totalPages,
        hasMore: usePagination ? page < totalPages : false,
      },
    });
  } catch (error: unknown) {
    console.error('[Transactions] Fetch error:', error);
    return res.status(500).json({ error: 'Failed to fetch transactions.' });
  }
});

// POST /api/transactions
router.post('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const { transactions, transaction, closingBalance } = req.body;

    const listToInsert = Array.isArray(transactions)
      ? transactions
      : transaction
      ? [transaction]
      : [];

    if (listToInsert.length === 0) {
      return res.status(400).json({ error: 'No transaction data provided.' });
    }

    const inserted = await db.addTransactions(userEmail, listToInsert);

    // If transactions were imported, update statementUploaded flag and totalBalance if closing balance provided
    const currentUser = await db.findUserByEmail(userEmail);
    let updatedTotalBalance: number | undefined = undefined;
    if (currentUser) {
      const newCount = (currentUser.statementUploadsCount || 0) + (Array.isArray(transactions) ? 1 : 0);
      const userUpdates: Partial<UserDocument> = {
        statementUploaded: true,
        statementUploadsCount: newCount,
      };

      const numericClosingBal =
        typeof closingBalance === 'number'
          ? closingBalance
          : typeof closingBalance === 'string' && closingBalance.trim() !== ''
          ? parseFloat(closingBalance)
          : undefined;

      if (numericClosingBal !== undefined && !isNaN(numericClosingBal)) {
        userUpdates.totalBalance = Math.round(numericClosingBal * 100) / 100;
        updatedTotalBalance = userUpdates.totalBalance;
      }

      await db.updateUser(userEmail, userUpdates);
    }

    return res.status(201).json({
      message: `Successfully processed ${inserted.length} transaction(s)`,
      transactions: inserted,
      totalBalance: updatedTotalBalance,
    });
  } catch (error: unknown) {
    console.error('[Transactions] Add error:', error);
    return res.status(500).json({ error: 'Failed to save transactions.' });
  }
});

// PUT /api/transactions/:id
router.put('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const txnId = getParamString(req.params.id);
    const updates = req.body;

    const updated = await db.updateTransaction(userEmail, txnId, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    return res.json({ message: 'Transaction updated successfully', transaction: updated });
  } catch (error: unknown) {
    console.error('[Transactions] Update error:', error);
    return res.status(500).json({ error: 'Failed to update transaction.' });
  }
});

// DELETE /api/transactions — clear all transactions for current user
router.delete('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const deletedCount = await db.clearTransactions(userEmail);
    return res.json({ message: `Successfully cleared ${deletedCount} transaction(s)`, deletedCount });
  } catch (error: unknown) {
    console.error('[Transactions] Clear all error:', error);
    return res.status(500).json({ error: 'Failed to clear transactions.' });
  }
});

// DELETE /api/transactions/:id
router.delete('/:id', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userEmail = req.user!.email;
    const txnId = getParamString(req.params.id);

    const success = await db.deleteTransaction(userEmail, txnId);
    if (!success) {
      return res.status(404).json({ error: 'Transaction not found or already deleted.' });
    }

    return res.json({ message: 'Transaction deleted successfully' });
  } catch (error: unknown) {
    console.error('[Transactions] Delete error:', error);
    return res.status(500).json({ error: 'Failed to delete transaction.' });
  }
});

export default router;
