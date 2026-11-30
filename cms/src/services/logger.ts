import crypto from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';
import {getClientIp} from '../middleware/security.js';

export type LogLevel = 'info' | 'warn' | 'error';

export function logEvent(
  level: LogLevel,
  message: string,
  meta: Record<string, unknown> = {},
): void {
  if (process.env.NODE_ENV === 'test') return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...meta,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export function requestLoggerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const isApi = req.path.startsWith('/api');
  if (!isApi && (req.method === 'GET' || req.method === 'HEAD')) {
    const startedAt = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      if (res.statusCode < 400 && durationMs < 1000) return;
      const level: LogLevel = res.statusCode >= 500 ? 'error' : 'warn';
      logEvent(level, 'http_request', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs,
        ip: getClientIp(req),
      });
    });
    next();
    return;
  }

  const reqId =
    (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].trim()) ||
    crypto.randomBytes(6).toString('hex');
  res.setHeader('X-Request-Id', reqId);

  const startedAt = Date.now();
  res.on('finish', () => {
    // Skip noisy polling endpoints in normal info logs unless slow/error
    const isHealthOrPoll =
      req.path === '/api/health' || req.path === '/api/docusaurus/status';
    const durationMs = Date.now() - startedAt;
    if (isHealthOrPoll && res.statusCode < 400 && durationMs < 1000) {
      return;
    }
    const level: LogLevel =
      res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logEvent(level, 'http_request', {
      reqId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs,
      ip: getClientIp(req),
    });
  });
  next();
}
