import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import crypto from 'crypto';

/**
 * API Key validation middleware
 * Validates API keys for service-to-service communication
 */
export const validateApiKey = (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key'] as string;
  const validApiKeys = (process.env.VALID_API_KEYS || '').split(',').filter(Boolean);

  if (!apiKey) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'API key is required',
      timestamp: new Date().toISOString(),
    });
  }

  if (!validApiKeys.includes(apiKey)) {
    logger.warn('Invalid API key attempt', { apiKey: apiKey.substring(0, 8) + '...' });
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Invalid API key',
      timestamp: new Date().toISOString(),
    });
  }

  next();
};

/**
 * Input sanitization middleware
 * Sanitizes user input to prevent XSS and injection attacks
 */
export const sanitizeInput = (req: Request, res: Response, next: NextFunction) => {
  // Sanitize query parameters
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }

  // Sanitize body
  if (req.body) {
    req.body = sanitizeObject(req.body);
  }

  next();
};

/**
 * Sanitize object by removing potentially dangerous content
 */
function sanitizeObject(obj: any): any {
  if (typeof obj === 'string') {
    return sanitizeString(obj);
  }

  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }

  if (obj && typeof obj === 'object') {
    const sanitized: any = {};
    for (const [key, value] of Object.entries(obj)) {
      sanitized[key] = sanitizeObject(value);
    }
    return sanitized;
  }

  return obj;
}

/**
 * Sanitize string by escaping HTML and removing scripts
 */
function sanitizeString(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
}

/**
 * DDoS protection middleware
 * Tracks request patterns and blocks suspicious activity
 */
const requestTracker = new Map<string, { count: number; firstRequest: number }>();
const WINDOW_MS = 60000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 1000;
const CLEANUP_INTERVAL = 300000; // 5 minutes

// Cleanup old entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of requestTracker.entries()) {
    if (now - data.firstRequest > WINDOW_MS) {
      requestTracker.delete(ip);
    }
  }
}, CLEANUP_INTERVAL);

export const ddosProtection = (req: Request, res: Response, next: NextFunction) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  let tracker = requestTracker.get(ip);

  if (!tracker || now - tracker.firstRequest > WINDOW_MS) {
    tracker = { count: 1, firstRequest: now };
    requestTracker.set(ip, tracker);
    return next();
  }

  tracker.count++;

  if (tracker.count > MAX_REQUESTS_PER_WINDOW) {
    logger.warn('DDoS protection triggered', { ip, count: tracker.count });
    return res.status(429).json({
      success: false,
      error: 'Too Many Requests',
      message: 'Too many requests from this IP, please try again later',
      timestamp: new Date().toISOString(),
      retryAfter: Math.ceil((WINDOW_MS - (now - tracker.firstRequest)) / 1000),
    });
  }

  next();
};

/**
 * Request signing middleware for enhanced security
 */
export const validateRequestSignature = (secret: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const signature = req.headers['x-signature'] as string;
    const timestamp = req.headers['x-timestamp'] as string;

    if (!signature || !timestamp) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Request signature is required',
        timestamp: new Date().toISOString(),
      });
    }

    // Validate timestamp (prevent replay attacks)
    const requestTime = parseInt(timestamp, 10);
    const now = Date.now();
    const MAX_AGE = 300000; // 5 minutes

    if (Math.abs(now - requestTime) > MAX_AGE) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Request timestamp is too old',
        timestamp: new Date().toISOString(),
      });
    }

    // Validate signature
    const payload = JSON.stringify(req.body) + timestamp;
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');

    if (signature !== expectedSignature) {
      logger.warn('Invalid request signature', { ip: req.ip });
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Invalid request signature',
        timestamp: new Date().toISOString(),
      });
    }

    next();
  };
};

/**
 * Content Security Policy middleware
 */
export const contentSecurityPolicy = (req: Request, res: Response, next: NextFunction) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none';"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  next();
};

/**
 * IP Whitelist middleware
 */
export const ipWhitelist = (allowedIPs: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || '';

    if (!allowedIPs.includes(ip)) {
      logger.warn('Blocked request from non-whitelisted IP', { ip });
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'Access denied from your IP address',
        timestamp: new Date().toISOString(),
      });
    }

    next();
  };
};
