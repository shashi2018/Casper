import { Request, Response, NextFunction } from 'express';
import { loadSecret } from '../utils/secrets/load-secret';
import { getLogger } from '../bot/utils/logger';

let cachedSecret: string | null = null;

async function getJobSecret(): Promise<string> {
  if (!cachedSecret) {
    cachedSecret = await loadSecret('CASPER_JOB_SECRET');
  }
  return cachedSecret;
}

/**
 * Middleware that authenticates Cloud Scheduler requests.
 * Cloud Scheduler must include `Authorization: Bearer <CASPER_JOB_SECRET>`
 * and the `X-CloudScheduler-JobName` header.
 */
export function cloudSchedulerAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const logger = getLogger();

  // Must come from Cloud Scheduler
  const jobName = req.headers['x-cloudscheduler-jobname'];
  if (!jobName) {
    logger.warn('Job request missing X-CloudScheduler-JobName header', {
      ip: req.ip,
      path: req.path,
    });
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  // Async token check — wrap in a void-returning function to satisfy Express
  void (async () => {
    try {
      const secret = await getJobSecret();
      const auth = req.headers['authorization'] ?? '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';

      if (!token || token !== secret) {
        logger.warn('Job request failed auth', { job: jobName, ip: req.ip });
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      next();
    } catch (err) {
      logger.error('cloudSchedulerAuth secret load failed', err as Error);
      res.status(500).json({ error: 'Internal error' });
    }
  })();
}
