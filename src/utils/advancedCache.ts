import { redisClient } from '../config/redis';
import { logger } from './logger';
import { cacheCounter } from './prometheus';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string;
  tags?: string[];
}

export class AdvancedCache {
  private defaultTTL: number;
  private prefix: string;

  constructor(prefix: string = 'cache', defaultTTL: number = 300) {
    this.prefix = prefix;
    this.defaultTTL = defaultTTL;
  }

  /**
   * Generate cache key
   */
  private generateKey(key: string, prefix?: string): string {
    return `${prefix || this.prefix}:${key}`;
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string, options: CacheOptions = {}): Promise<T | null> {
    try {
      const cacheKey = this.generateKey(key, options.prefix);
      const value = await redisClient.get(cacheKey);

      if (value) {
        cacheCounter.inc({ operation: 'get', result: 'hit' });
        logger.debug('Cache hit', { key: cacheKey });
        return JSON.parse(value) as T;
      }

      cacheCounter.inc({ operation: 'get', result: 'miss' });
      logger.debug('Cache miss', { key: cacheKey });
      return null;
    } catch (error) {
      logger.error('Cache get error', { key, error });
      cacheCounter.inc({ operation: 'get', result: 'error' });
      return null;
    }
  }

  /**
   * Set value in cache
   */
  async set(key: string, value: any, options: CacheOptions = {}): Promise<boolean> {
    try {
      const cacheKey = this.generateKey(key, options.prefix);
      const ttl = options.ttl || this.defaultTTL;
      const serialized = JSON.stringify(value);

      await redisClient.setEx(cacheKey, ttl, serialized);

      // Add tags for cache invalidation
      if (options.tags && options.tags.length > 0) {
        await this.addTags(cacheKey, options.tags);
      }

      cacheCounter.inc({ operation: 'set', result: 'success' });
      logger.debug('Cache set', { key: cacheKey, ttl });
      return true;
    } catch (error) {
      logger.error('Cache set error', { key, error });
      cacheCounter.inc({ operation: 'set', result: 'error' });
      return false;
    }
  }

  /**
   * Delete value from cache
   */
  async delete(key: string, prefix?: string): Promise<boolean> {
    try {
      const cacheKey = this.generateKey(key, prefix);
      await redisClient.del(cacheKey);
      cacheCounter.inc({ operation: 'delete', result: 'success' });
      logger.debug('Cache deleted', { key: cacheKey });
      return true;
    } catch (error) {
      logger.error('Cache delete error', { key, error });
      cacheCounter.inc({ operation: 'delete', result: 'error' });
      return false;
    }
  }

  /**
   * Get or set (cache-aside pattern)
   */
  async getOrSet<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    // Try to get from cache
    const cached = await this.get<T>(key, options);
    if (cached !== null) {
      return cached;
    }

    // Fetch data
    const data = await fetcher();

    // Store in cache
    await this.set(key, data, options);

    return data;
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidateByPattern(pattern: string): Promise<number> {
    try {
      const keys = await redisClient.keys(`${this.prefix}:${pattern}`);
      if (keys.length === 0) {
        return 0;
      }

      await redisClient.del(keys);
      cacheCounter.inc({ operation: 'invalidate_pattern', result: 'success' });
      logger.info('Cache invalidated by pattern', { pattern, count: keys.length });
      return keys.length;
    } catch (error) {
      logger.error('Cache invalidate by pattern error', { pattern, error });
      cacheCounter.inc({ operation: 'invalidate_pattern', result: 'error' });
      return 0;
    }
  }

  /**
   * Add tags to a cache key for grouped invalidation
   */
  private async addTags(key: string, tags: string[]): Promise<void> {
    try {
      for (const tag of tags) {
        const tagKey = `${this.prefix}:tag:${tag}`;
        await redisClient.sAdd(tagKey, key);
      }
    } catch (error) {
      logger.error('Error adding cache tags', { key, tags, error });
    }
  }

  /**
   * Invalidate cache by tags
   */
  async invalidateByTags(tags: string[]): Promise<number> {
    try {
      let totalInvalidated = 0;

      for (const tag of tags) {
        const tagKey = `${this.prefix}:tag:${tag}`;
        const keys = await redisClient.sMembers(tagKey);

        if (keys.length > 0) {
          await redisClient.del(keys);
          await redisClient.del(tagKey);
          totalInvalidated += keys.length;
        }
      }

      cacheCounter.inc({ operation: 'invalidate_tags', result: 'success' });
      logger.info('Cache invalidated by tags', { tags, count: totalInvalidated });
      return totalInvalidated;
    } catch (error) {
      logger.error('Cache invalidate by tags error', { tags, error });
      cacheCounter.inc({ operation: 'invalidate_tags', result: 'error' });
      return 0;
    }
  }

  /**
   * Cache warming - preload cache with data
   */
  async warm(entries: Array<{ key: string; fetcher: () => Promise<any>; options?: CacheOptions }>): Promise<void> {
    try {
      logger.info('Starting cache warming', { count: entries.length });

      await Promise.all(
        entries.map(async ({ key, fetcher, options }) => {
          try {
            const data = await fetcher();
            await this.set(key, data, options);
          } catch (error) {
            logger.error('Cache warming error for key', { key, error });
          }
        })
      );

      logger.info('Cache warming completed', { count: entries.length });
    } catch (error) {
      logger.error('Cache warming failed', error);
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<{
    keys: number;
    memoryUsed: string;
    hits: number;
    misses: number;
  }> {
    try {
      const keys = await redisClient.keys(`${this.prefix}:*`);
      const info = await redisClient.info('memory');

      // Parse memory info
      const memoryMatch = info.match(/used_memory_human:([^\r\n]+)/);
      const memoryUsed = memoryMatch ? memoryMatch[1] : 'unknown';

      return {
        keys: keys.length,
        memoryUsed,
        hits: 0, // Would need to track this separately
        misses: 0, // Would need to track this separately
      };
    } catch (error) {
      logger.error('Error getting cache stats', error);
      return {
        keys: 0,
        memoryUsed: 'unknown',
        hits: 0,
        misses: 0,
      };
    }
  }

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    try {
      const keys = await redisClient.keys(`${this.prefix}:*`);
      if (keys.length > 0) {
        await redisClient.del(keys);
      }
      logger.info('Cache cleared', { count: keys.length });
    } catch (error) {
      logger.error('Error clearing cache', error);
    }
  }

  /**
   * Multi-tier cache - combine memory and Redis
   */
  private memoryCache = new Map<string, { value: any; expires: number }>();

  async getMultiTier<T>(key: string, options: CacheOptions = {}): Promise<T | null> {
    // Check memory cache first (L1)
    const cacheKey = this.generateKey(key, options.prefix);
    const memCached = this.memoryCache.get(cacheKey);

    if (memCached && memCached.expires > Date.now()) {
      cacheCounter.inc({ operation: 'get', result: 'memory_hit' });
      return memCached.value as T;
    }

    // Check Redis cache (L2)
    const redisCached = await this.get<T>(key, options);
    if (redisCached !== null) {
      // Store in memory cache for faster access
      this.memoryCache.set(cacheKey, {
        value: redisCached,
        expires: Date.now() + 60000, // 1 minute in memory
      });
      return redisCached;
    }

    return null;
  }

  async setMultiTier(key: string, value: any, options: CacheOptions = {}): Promise<boolean> {
    const cacheKey = this.generateKey(key, options.prefix);

    // Store in memory cache
    this.memoryCache.set(cacheKey, {
      value,
      expires: Date.now() + 60000, // 1 minute in memory
    });

    // Store in Redis
    return this.set(key, value, options);
  }
}

// Export singleton instance
export const advancedCache = new AdvancedCache();
