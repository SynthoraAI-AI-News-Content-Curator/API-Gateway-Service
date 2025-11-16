import { Request, Response, NextFunction } from 'express';
import { redisClient } from '../config/redis';
import { logger } from '../utils/logger';

const CACHE_ENABLED = process.env.CACHE_ENABLED === 'true';
const CACHE_TTL = parseInt(process.env.CACHE_TTL || '300'); // 5 minutes default

export interface CacheOptions {
  ttl?: number;
  keyPrefix?: string;
  enabled?: boolean;
}

export const cache = (options: CacheOptions = {}) => {
  const {
    ttl = CACHE_TTL,
    keyPrefix = 'cache:',
    enabled = CACHE_ENABLED,
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    // Skip caching if disabled or not a GET request
    if (!enabled || req.method !== 'GET' || !redisClient.isOpen) {
      return next();
    }

    // Generate cache key from URL and query params
    const cacheKey = `${keyPrefix}${req.originalUrl || req.url}`;

    try {
      // Try to get cached response
      const cachedData = await redisClient.get(cacheKey);

      if (cachedData) {
        logger.debug(`Cache hit for key: ${cacheKey}`);
        const parsed = JSON.parse(cachedData);

        // Send cached response
        return res.status(200)
          .set('X-Cache', 'HIT')
          .json(parsed);
      }

      logger.debug(`Cache miss for key: ${cacheKey}`);

      // Store original res.json function
      const originalJson = res.json.bind(res);

      // Override res.json to cache the response
      res.json = function (body: any) {
        // Cache the response
        redisClient
          .setEx(cacheKey, ttl, JSON.stringify(body))
          .catch((err) => logger.error('Cache set error:', err));

        // Set cache header
        res.set('X-Cache', 'MISS');

        // Call original json function
        return originalJson(body);
      };

      next();
    } catch (error) {
      logger.error('Cache middleware error:', error);
      next();
    }
  };
};

export const invalidateCache = async (pattern: string = '*'): Promise<number> => {
  try {
    if (!redisClient.isOpen) {
      return 0;
    }

    const keys = await redisClient.keys(`cache:${pattern}`);

    if (keys.length === 0) {
      return 0;
    }

    const deleted = await redisClient.del(keys);
    logger.info(`Invalidated ${deleted} cache entries matching pattern: ${pattern}`);

    return deleted;
  } catch (error) {
    logger.error('Cache invalidation error:', error);
    return 0;
  }
};
