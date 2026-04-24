import { Request, Response, NextFunction } from 'express';
import { getLogger } from '../bot/utils/logger';

/**
 * Middleware that gates job endpoints to Cloud Scheduler.
 *
 * Primary auth: Cloud Run IAM enforces the OIDC token sent by Cloud Scheduler
 * (only the casper-scheduler-invoker service account has roles/run.invoker).
 *
 * Secondary check: X-CloudScheduler-JobName header, which Cloud Scheduler
 * adds automatically. This rejects ad-hoc callers who somehow bypass IAM
 * (e.g. inside-VPC lateral movement without the scheduler SA creds).
 */
export function cloudSchedulerAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const jobName = req.headers['x-cloudscheduler-jobname'];
  if (!jobName) {
    getLogger().warn('Job request missing X-CloudScheduler-JobName', {
      ip: req.ip,
      path: req.path,
    });
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  next();
}
