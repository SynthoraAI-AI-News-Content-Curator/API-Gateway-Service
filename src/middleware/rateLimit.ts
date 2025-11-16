import rateLimit from 'express-rate-limit';
import { redisClient } from '../config/redis';
import { logger } from '../utils/logger';

// Redis-backed rate limiter store
class RedisStore {
  private prefix: string;
  private resetExpiryOnChange: boolean;

  constructor(options: { prefix?: string; resetExpiryOnChange?: boolean } = {}) {
    this.prefix = options.prefix || 'rl:';
    this.resetExpiryOnChange = options.resetExpiryOnChange || false;
  }

  async increment(key: string): Promise<{ totalHits: number; resetTime: Date | undefined }> {
    const redisKey = this.prefix + key;

    try {
      if (!redisClient.isOpen) {
        // Fallback to in-memory if Redis is not available
        return { totalHits: 1, resetTime: undefined };
      }

      const current = await redisClient.get(redisKey);
      const hits = current ? parseInt(current) + 1 : 1;

      if (!current) {
        const windowMs = parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000');
        await redisClient.setEx(redisKey, Math.floor(windowMs / 1000), hits.toString());
      } else {
        await redisClient.set(redisKey, hits.toString(), { KEEPTTL: true });
      }

      const ttl = await redisClient.ttl(redisKey);
      const resetTime = ttl > 0 ? new Date(Date.now() + ttl * 1000) : undefined;

      return { totalHits: hits, resetTime };
    } catch (error) {
      logger.error('Redis rate limit error:', error);
      return { totalHits: 1, resetTime: undefined };
    }
  }

  async decrement(key: string): Promise<void> {
    const redisKey = this.prefix + key;

    try {
      if (redisClient.isOpen) {
        await redisClient.decr(redisKey);
      }
    } catch (error) {
      logger.error('Redis rate limit decrement error:', error);
    }
  }

  async resetKey(key: string): Promise<void> {
    const redisKey = this.prefix + key;

    try {
      if (redisClient.isOpen) {
        await redisClient.del(redisKey);
      }
    } catch (error) {
      logger.error('Redis rate limit reset error:', error);
    }
  }
}

// Standard rate limiter (100 requests per 15 minutes)
export const standardRateLimit = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  message: {
    success: false,
    error: 'Too Many Requests',
    message: 'Rate limit exceeded. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please try again later.',
    });
  },
});

// Strict rate limiter for auth endpoints (5 requests per 15 minutes)
export const authRateLimit = rateLimit({
  windowMs: 900000, // 15 minutes
  max: 5,
  skipSuccessfulRequests: false,
  message: {
    success: false,
    error: 'Too Many Requests',
    message: 'Too many authentication attempts. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Lenient rate limiter for public endpoints (200 requests per 15 minutes)
export const publicRateLimit = rateLimit({
  windowMs: 900000,
  max: 200,
  message: {
    success: false,
    error: 'Too Many Requests',
    message: 'Rate limit exceeded. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
