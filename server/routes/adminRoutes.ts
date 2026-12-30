import { Router, Response } from 'express';
import { db } from '../config/db';
import { UserModel } from '../models/User';
import { TransactionModel } from '../models/Transaction';
import { GoalModel } from '../models/Goal';
import { AssetModel } from '../models/Asset';
import { localDb } from '../storage/localDb';
import { authenticateToken, requireAdmin, type AuthenticatedRequest } from '../middleware/auth';
import { getParamString } from '../utils/helpers';
import type { UserDocument } from '../types';

const router = Router();

// Require both valid token AND admin privileges for all admin routes
router.use(authenticateToken);
router.use(requireAdmin);

// GET /api/admin/users (supports optional ?page=1&limit=50 pagination)
router.get('/users', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawPage = Number(req.query.page);
    const rawLimit = Number(req.query.limit);
    const usePagination = Number.isFinite(rawPage) || Number.isFinite(rawLimit);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;

    const users = await db.getAllUsers();
    const total = users.length;
    const sliced = usePagination ? users.slice((page - 1) * limit, page * limit) : users;

    // Return sanitized users
    const sanitized = sliced.map(u => ({
      id: u.id,
      email: u.email,
      name: u.name,
      monthlyIncome: u.monthlyIncome,
      totalBalance: u.totalBalance,
      savingsPercent: u.savingsPercent,
      currentPlan: u.currentPlan,
      expenses: u.expenses,
      isOnboarded: u.isOnboarded,
      isAdmin: u.isAdmin,
      statementUploaded: u.statementUploaded,
      statementUploadsCount: u.statementUploadsCount,
      failedLoginAttempts: u.failedLoginAttempts,
      lockedUntil: u.lockedUntil,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    }));

    const totalPages = usePagination ? Math.max(1, Math.ceil(total / limit)) : 1;
    return res.json({
      users: sanitized,
      pagination: {
        page: usePagination ? page : 1,
        limit: usePagination ? limit : total,
        total,
        totalPages,
        hasMore: usePagination ? page < totalPages : false,
      },
    });
  } catch (error: unknown) {
    console.error('[Admin] Fetch users error:', error);
    return res.status(500).json({ error: 'Failed to fetch users.' });
  }
});

// GET /api/admin/stats
router.get('/stats', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const users = await db.getAllUsers();
    const totalUsers = users.length;
    const onboardedUsers = users.filter(u => u.isOnboarded).length;
    const proUsers = users.filter(u => u.currentPlan === 'Pro' || u.currentPlan === 'Elite').length;
    const totalBalance = users.reduce((sum, u) => sum + (u.totalBalance || 0), 0);

    return res.json({
      stats: {
        totalUsers,
        onboardedUsers,
        proUsers,
        totalBalance,
        serverUptimeSeconds: Math.floor(process.uptime()),
        database: db.getStatus(),
      },
    });
  } catch (error: unknown) {
    console.error('[Admin] Stats error:', error);
    return res.status(500).json({ error: 'Failed to fetch stats.' });
  }
});

// PUT /api/admin/users/:email
router.put('/users/:email', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetEmail = getParamString(req.params.email).trim().toLowerCase();
    const adminEmail = (process.env.ADMIN_EMAIL || 'finsight27@gmail.com').trim().toLowerCase();
    const { currentPlan, isAdmin, unlock } = req.body;

    const updates: Partial<UserDocument> = {};
    if (currentPlan) updates.currentPlan = currentPlan;
    if (typeof isAdmin === 'boolean') {
      if (isAdmin && targetEmail !== adminEmail) {
        return res.status(400).json({ error: 'Administrative privileges can only be held by the designated administrator (finsight27@gmail.com).' });
      }
      if (!isAdmin && targetEmail === adminEmail) {
        return res.status(400).json({ error: 'Cannot revoke administrator status from the primary administrator account.' });
      }
      updates.isAdmin = targetEmail === adminEmail;
    }
    if (unlock) {
      updates.failedLoginAttempts = 0;
      updates.lockedUntil = null;
    }

    const updated = await db.updateUser(targetEmail, updates);
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ message: 'User updated successfully', user: updated });
  } catch (error: unknown) {
    console.error('[Admin] Update user error:', error);
    return res.status(500).json({ error: 'Failed to update user.' });
  }
});

// GET /api/admin/database/overview
router.get('/database/overview', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const isMongo = db.isMongoActive();
    let collections: Array<{ name: string; count: number }> = [];

    if (isMongo) {
      const [usersCount, txnCount, goalCount, assetCount] = await Promise.all([
        UserModel.countDocuments(),
        TransactionModel.countDocuments(),
        GoalModel.countDocuments(),
        AssetModel.countDocuments(),
      ]);
      collections = [
        { name: 'users', count: usersCount },
        { name: 'transactions', count: txnCount },
        { name: 'goals', count: goalCount },
        { name: 'assets', count: assetCount },
      ];
    } else {
      const state = localDb.getState();
      collections = [
        { name: 'users', count: Object.keys(state.users || {}).length },
        { name: 'transactions', count: Object.values(state.transactions || {}).flat().length },
        { name: 'goals', count: Object.values(state.goals || {}).flat().length },
        { name: 'assets', count: Object.values(state.portfolio || {}).flat().length },
      ];
    }

    return res.json({
      status: db.getStatus(),
      collections,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch database overview' });
  }
});

// GET /api/admin/database/collection/:name (supports ?page=1&limit=50 pagination)
router.get('/database/collection/:name', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const name = getParamString(req.params.name).toLowerCase();
    const rawPage = Number(req.query.page);
    const rawLimit = Number(req.query.limit);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 50;
    const skip = (page - 1) * limit;

    const isMongo = db.isMongoActive();
    let documents: unknown[] = [];
    let total = 0;

    if (isMongo) {
      let rows: Array<{ toJSON?: () => unknown }> = [];
      if (name === 'users') {
        [rows, total] = await Promise.all([
          UserModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
          UserModel.countDocuments(),
        ]);
      } else if (name === 'transactions') {
        [rows, total] = await Promise.all([
          TransactionModel.find().sort({ date: -1 }).skip(skip).limit(limit),
          TransactionModel.countDocuments(),
        ]);
      } else if (name === 'goals') {
        [rows, total] = await Promise.all([
          GoalModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
          GoalModel.countDocuments(),
        ]);
      } else if (name === 'assets') {
        [rows, total] = await Promise.all([
          AssetModel.find().sort({ symbol: 1 }).skip(skip).limit(limit),
          AssetModel.countDocuments(),
        ]);
      }
      documents = rows.map(d => (d.toJSON ? d.toJSON() : d));
    } else {
      const state = localDb.getState();
      let allDocs: unknown[] = [];
      if (name === 'users') {
        allDocs = Object.values(state.users || {});
      } else if (name === 'transactions') {
        allDocs = Object.values(state.transactions || {}).flat();
      } else if (name === 'goals') {
        allDocs = Object.values(state.goals || {}).flat();
      } else if (name === 'assets') {
        allDocs = Object.values(state.portfolio || {}).flat();
      }
      total = allDocs.length;
      documents = allDocs.slice(skip, skip + limit);
    }

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return res.json({
      collection: name,
      count: documents.length,
      documents,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch collection data' });
  }
});

export default router;
