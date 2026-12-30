import crypto from 'crypto';
import { getRedis } from '../../lib/redis';
import { getErrorMessage } from '../utils/helpers';

export type BackgroundJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface BackgroundJobRecord<T = unknown> {
  id: string;
  type: string;
  ownerEmail: string;
  status: BackgroundJobStatus;
  progressMessage: string;
  createdAt: string;
  updatedAt: string;
  result?: T;
  error?: string;
}

const JOB_TTL_SECONDS = 60 * 30; // 30 minutes
const MAX_LOCAL_JOBS = 150;
const localJobStore = new Map<string, BackgroundJobRecord>();

const jobKey = (jobId: string) => `finsight:job:${jobId}`;

async function persistJob(job: BackgroundJobRecord): Promise<void> {
  localJobStore.set(job.id, job);
  if (localJobStore.size > MAX_LOCAL_JOBS) {
    const oldestKey = localJobStore.keys().next().value;
    if (oldestKey) localJobStore.delete(oldestKey);
  }

  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(jobKey(job.id), JSON.stringify(job), { ex: JOB_TTL_SECONDS });
    } catch (err) {
      console.warn('[JobQueue] Redis write warning (using in-memory state):', getErrorMessage(err));
    }
  }
}

export async function getBackgroundJob<T = unknown>(
  jobId: string,
  ownerEmail?: string
): Promise<BackgroundJobRecord<T> | null> {
  let job: BackgroundJobRecord<T> | undefined = localJobStore.get(jobId) as BackgroundJobRecord<T> | undefined;

  if (!job) {
    const redis = getRedis();
    if (redis) {
      try {
        const raw = await redis.get<string | BackgroundJobRecord<T>>(jobKey(jobId));
        if (raw) {
          job = typeof raw === 'string' ? (JSON.parse(raw) as BackgroundJobRecord<T>) : raw;
        }
      } catch (err) {
        console.warn('[JobQueue] Redis read warning:', getErrorMessage(err));
      }
    }
  }

  if (!job) return null;
  if (ownerEmail && job.ownerEmail !== ownerEmail.trim().toLowerCase()) {
    return null;
  }
  return job;
}

/**
 * Enqueues a slow asynchronous task onto the non-blocking background runner,
 * persisting job state to Upstash Redis when available with in-memory fallback.
 */
export async function enqueueBackgroundJob<T>(
  type: string,
  ownerEmail: string,
  initialMessage: string,
  worker: (updateProgress: (msg: string) => Promise<void>) => Promise<T>
): Promise<BackgroundJobRecord<T>> {
  const now = new Date().toISOString();
  const job: BackgroundJobRecord<T> = {
    id: `job_${crypto.randomBytes(6).toString('hex')}`,
    type,
    ownerEmail: ownerEmail.trim().toLowerCase(),
    status: 'queued',
    progressMessage: initialMessage,
    createdAt: now,
    updatedAt: now,
  };

  await persistJob(job);

  // Schedule outside current HTTP request lifecycle
  setImmediate(async () => {
    const updateProgress = async (msg: string) => {
      job.progressMessage = msg;
      job.updatedAt = new Date().toISOString();
      await persistJob(job);
    };

    try {
      job.status = 'processing';
      job.updatedAt = new Date().toISOString();
      await persistJob(job);

      const result = await worker(updateProgress);
      job.status = 'completed';
      job.result = result;
      job.progressMessage = 'Completed';
      job.updatedAt = new Date().toISOString();
      await persistJob(job);
    } catch (err: unknown) {
      job.status = 'failed';
      job.error = getErrorMessage(err, 'Background job execution failed.');
      job.progressMessage = 'Failed';
      job.updatedAt = new Date().toISOString();
      await persistJob(job);
    }
  });

  return job;
}
