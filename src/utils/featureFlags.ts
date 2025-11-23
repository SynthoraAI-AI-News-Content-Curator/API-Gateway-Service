import { redisClient } from '../config/redis';
import { logger } from './logger';

export interface FeatureFlag {
  name: string;
  enabled: boolean;
  description?: string;
  rolloutPercentage?: number; // 0-100
  enabledFor?: string[]; // User IDs or roles
  disabledFor?: string[]; // User IDs or roles
  metadata?: Record<string, any>;
}

export class FeatureFlagManager {
  private prefix = 'feature_flags';
  private localCache = new Map<string, FeatureFlag>();
  private cacheTTL = 60000; // 1 minute
  private lastSync = 0;

  /**
   * Initialize feature flags with defaults
   */
  async initialize(defaults: FeatureFlag[]): Promise<void> {
    try {
      for (const flag of defaults) {
        const existing = await this.getFlag(flag.name);
        if (!existing) {
          await this.setFlag(flag);
        }
      }
      logger.info('Feature flags initialized', { count: defaults.length });
    } catch (error) {
      logger.error('Error initializing feature flags', error);
    }
  }

  /**
   * Get feature flag
   */
  private async getFlag(name: string): Promise<FeatureFlag | null> {
    try {
      const key = `${this.prefix}:${name}`;
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error('Error getting feature flag', { name, error });
      return null;
    }
  }

  /**
   * Set feature flag
   */
  async setFlag(flag: FeatureFlag): Promise<void> {
    try {
      const key = `${this.prefix}:${flag.name}`;
      await redisClient.set(key, JSON.stringify(flag));
      this.localCache.set(flag.name, flag);
      logger.info('Feature flag set', { name: flag.name, enabled: flag.enabled });
    } catch (error) {
      logger.error('Error setting feature flag', { name: flag.name, error });
    }
  }

  /**
   * Check if feature is enabled
   */
  async isEnabled(name: string, context?: { userId?: string; role?: string }): Promise<boolean> {
    try {
      // Check local cache first
      const now = Date.now();
      if (now - this.lastSync < this.cacheTTL && this.localCache.has(name)) {
        return this.evaluateFlag(this.localCache.get(name)!, context);
      }

      // Fetch from Redis
      const flag = await this.getFlag(name);
      if (!flag) {
        logger.debug('Feature flag not found, defaulting to false', { name });
        return false;
      }

      // Update local cache
      this.localCache.set(name, flag);
      this.lastSync = now;

      return this.evaluateFlag(flag, context);
    } catch (error) {
      logger.error('Error checking feature flag', { name, error });
      return false;
    }
  }

  /**
   * Evaluate flag based on rules
   */
  private evaluateFlag(flag: FeatureFlag, context?: { userId?: string; role?: string }): boolean {
    // If flag is disabled, return false
    if (!flag.enabled) {
      return false;
    }

    // Check if user/role is explicitly disabled
    if (context?.userId && flag.disabledFor?.includes(context.userId)) {
      return false;
    }
    if (context?.role && flag.disabledFor?.includes(context.role)) {
      return false;
    }

    // Check if user/role is explicitly enabled
    if (context?.userId && flag.enabledFor?.includes(context.userId)) {
      return true;
    }
    if (context?.role && flag.enabledFor?.includes(context.role)) {
      return true;
    }

    // Check rollout percentage
    if (flag.rolloutPercentage !== undefined && flag.rolloutPercentage < 100) {
      if (context?.userId) {
        // Consistent hashing for gradual rollout
        const hash = this.hashUserId(context.userId);
        return hash < flag.rolloutPercentage;
      }
      // Random rollout if no user context
      return Math.random() * 100 < flag.rolloutPercentage;
    }

    // Default to enabled if all checks pass
    return true;
  }

  /**
   * Hash user ID for consistent rollout
   */
  private hashUserId(userId: string): number {
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = (hash << 5) - hash + userId.charCodeAt(i);
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash) % 100;
  }

  /**
   * Enable feature flag
   */
  async enable(name: string): Promise<void> {
    const flag = await this.getFlag(name);
    if (flag) {
      flag.enabled = true;
      await this.setFlag(flag);
    }
  }

  /**
   * Disable feature flag
   */
  async disable(name: string): Promise<void> {
    const flag = await this.getFlag(name);
    if (flag) {
      flag.enabled = false;
      await this.setFlag(flag);
    }
  }

  /**
   * Set rollout percentage
   */
  async setRollout(name: string, percentage: number): Promise<void> {
    const flag = await this.getFlag(name);
    if (flag) {
      flag.rolloutPercentage = Math.max(0, Math.min(100, percentage));
      await this.setFlag(flag);
    }
  }

  /**
   * Get all feature flags
   */
  async getAllFlags(): Promise<FeatureFlag[]> {
    try {
      const keys = await redisClient.keys(`${this.prefix}:*`);
      const flags: FeatureFlag[] = [];

      for (const key of keys) {
        const data = await redisClient.get(key);
        if (data) {
          flags.push(JSON.parse(data));
        }
      }

      return flags;
    } catch (error) {
      logger.error('Error getting all feature flags', error);
      return [];
    }
  }

  /**
   * Delete feature flag
   */
  async deleteFlag(name: string): Promise<void> {
    try {
      const key = `${this.prefix}:${name}`;
      await redisClient.del(key);
      this.localCache.delete(name);
      logger.info('Feature flag deleted', { name });
    } catch (error) {
      logger.error('Error deleting feature flag', { name, error });
    }
  }

  /**
   * Sync local cache with Redis
   */
  async sync(): Promise<void> {
    try {
      const flags = await this.getAllFlags();
      this.localCache.clear();
      flags.forEach(flag => this.localCache.set(flag.name, flag));
      this.lastSync = Date.now();
      logger.debug('Feature flags synced', { count: flags.length });
    } catch (error) {
      logger.error('Error syncing feature flags', error);
    }
  }
}

// Export singleton instance
export const featureFlags = new FeatureFlagManager();

// Default feature flags
export const DEFAULT_FEATURE_FLAGS: FeatureFlag[] = [
  {
    name: 'advanced_caching',
    enabled: true,
    description: 'Enable advanced multi-tier caching',
    rolloutPercentage: 100,
  },
  {
    name: 'distributed_tracing',
    enabled: true,
    description: 'Enable OpenTelemetry distributed tracing',
    rolloutPercentage: 100,
  },
  {
    name: 'rate_limiting_v2',
    enabled: false,
    description: 'Enable new rate limiting algorithm',
    rolloutPercentage: 0,
  },
  {
    name: 'experimental_compression',
    enabled: false,
    description: 'Enable experimental compression for responses',
    rolloutPercentage: 10,
  },
  {
    name: 'enhanced_security',
    enabled: true,
    description: 'Enable enhanced security features',
    rolloutPercentage: 100,
  },
];
