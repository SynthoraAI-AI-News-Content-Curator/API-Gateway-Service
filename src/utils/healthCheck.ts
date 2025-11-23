import axios from 'axios';
import { redisClient } from '../config/redis';
import { logger } from './logger';
import { getAllCircuitBreakers } from './circuitBreaker';

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  uptime: number;
  version: string;
  environment: string;
  checks: {
    redis: HealthCheckResult;
    services: Record<string, HealthCheckResult>;
    circuitBreakers: Record<string, any>;
    memory: HealthCheckResult;
    cpu: HealthCheckResult;
  };
}

export interface HealthCheckResult {
  status: 'pass' | 'fail' | 'warn';
  message?: string;
  responseTime?: number;
  details?: any;
}

export class HealthChecker {
  private startTime: number;

  constructor() {
    this.startTime = Date.now();
  }

  /**
   * Perform comprehensive health check
   */
  async check(): Promise<HealthStatus> {
    const checks = await Promise.all([
      this.checkRedis(),
      this.checkServices(),
      this.checkCircuitBreakers(),
      this.checkMemory(),
      this.checkCPU(),
    ]);

    const [redis, services, circuitBreakers, memory, cpu] = checks;

    // Determine overall status
    const allChecks = [redis, memory, cpu, ...Object.values(services)];
    const hasFailed = allChecks.some((check) => check.status === 'fail');
    const hasWarning = allChecks.some((check) => check.status === 'warn');

    const status = hasFailed ? 'unhealthy' : hasWarning ? 'degraded' : 'healthy';

    return {
      status,
      timestamp: new Date().toISOString(),
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      checks: {
        redis,
        services,
        circuitBreakers,
        memory,
        cpu,
      },
    };
  }

  /**
   * Check Redis connection
   */
  private async checkRedis(): Promise<HealthCheckResult> {
    const start = Date.now();

    try {
      if (!redisClient.isOpen) {
        return {
          status: 'fail',
          message: 'Redis is not connected',
          responseTime: Date.now() - start,
        };
      }

      // Try to ping Redis
      await redisClient.ping();

      return {
        status: 'pass',
        message: 'Redis is connected and responsive',
        responseTime: Date.now() - start,
      };
    } catch (error) {
      logger.error('Redis health check failed', error);
      return {
        status: 'fail',
        message: `Redis check failed: ${(error as Error).message}`,
        responseTime: Date.now() - start,
      };
    }
  }

  /**
   * Check backend services
   */
  private async checkServices(): Promise<Record<string, HealthCheckResult>> {
    const services = ['backend', 'crawler', 'newsletter'];
    const serviceUrls: Record<string, string> = {
      backend: process.env.BACKEND_URL || '',
      crawler: process.env.CRAWLER_URL || '',
      newsletter: process.env.NEWSLETTER_URL || '',
    };

    const results: Record<string, HealthCheckResult> = {};

    await Promise.all(
      services.map(async (service) => {
        const url = serviceUrls[service];
        if (!url) {
          results[service] = {
            status: 'warn',
            message: 'Service URL not configured',
          };
          return;
        }

        const start = Date.now();
        try {
          const response = await axios.get(`${url}/health`, {
            timeout: 5000,
            validateStatus: () => true,
          });

          const responseTime = Date.now() - start;

          if (response.status === 200) {
            results[service] = {
              status: 'pass',
              message: 'Service is healthy',
              responseTime,
            };
          } else {
            results[service] = {
              status: 'warn',
              message: `Service returned status ${response.status}`,
              responseTime,
            };
          }
        } catch (error) {
          results[service] = {
            status: 'fail',
            message: `Service is unreachable: ${(error as Error).message}`,
            responseTime: Date.now() - start,
          };
        }
      })
    );

    return results;
  }

  /**
   * Check circuit breaker states
   */
  private async checkCircuitBreakers(): Promise<Record<string, any>> {
    const breakers = getAllCircuitBreakers();
    const results: Record<string, any> = {};

    breakers.forEach((breaker, name) => {
      results[name] = breaker.getStats();
    });

    return results;
  }

  /**
   * Check memory usage
   */
  private async checkMemory(): Promise<HealthCheckResult> {
    const memUsage = process.memoryUsage();
    const heapUsedMB = Math.round(memUsage.heapUsed / 1024 / 1024);
    const heapTotalMB = Math.round(memUsage.heapTotal / 1024 / 1024);
    const heapUsagePercent = Math.round((memUsage.heapUsed / memUsage.heapTotal) * 100);

    // Warn if heap usage is over 80%
    if (heapUsagePercent > 80) {
      return {
        status: 'warn',
        message: `High memory usage: ${heapUsagePercent}%`,
        details: {
          heapUsedMB,
          heapTotalMB,
          heapUsagePercent,
          rss: Math.round(memUsage.rss / 1024 / 1024),
          external: Math.round(memUsage.external / 1024 / 1024),
        },
      };
    }

    return {
      status: 'pass',
      message: `Memory usage: ${heapUsagePercent}%`,
      details: {
        heapUsedMB,
        heapTotalMB,
        heapUsagePercent,
        rss: Math.round(memUsage.rss / 1024 / 1024),
        external: Math.round(memUsage.external / 1024 / 1024),
      },
    };
  }

  /**
   * Check CPU usage
   */
  private async checkCPU(): Promise<HealthCheckResult> {
    const cpuUsage = process.cpuUsage();
    const uptime = process.uptime();

    // Calculate CPU usage percentage
    const userCPUPercent = (cpuUsage.user / 1000000 / uptime) * 100;
    const systemCPUPercent = (cpuUsage.system / 1000000 / uptime) * 100;
    const totalCPUPercent = userCPUPercent + systemCPUPercent;

    // Warn if CPU usage is over 70%
    if (totalCPUPercent > 70) {
      return {
        status: 'warn',
        message: `High CPU usage: ${totalCPUPercent.toFixed(2)}%`,
        details: {
          user: userCPUPercent.toFixed(2),
          system: systemCPUPercent.toFixed(2),
          total: totalCPUPercent.toFixed(2),
        },
      };
    }

    return {
      status: 'pass',
      message: `CPU usage: ${totalCPUPercent.toFixed(2)}%`,
      details: {
        user: userCPUPercent.toFixed(2),
        system: systemCPUPercent.toFixed(2),
        total: totalCPUPercent.toFixed(2),
      },
    };
  }

  /**
   * Quick liveness check (for Kubernetes liveness probe)
   */
  async liveness(): Promise<boolean> {
    // Just check if the process is running
    return true;
  }

  /**
   * Readiness check (for Kubernetes readiness probe)
   */
  async readiness(): Promise<boolean> {
    try {
      // Check Redis connection
      if (!redisClient.isOpen) {
        return false;
      }

      await redisClient.ping();
      return true;
    } catch (error) {
      logger.error('Readiness check failed', error);
      return false;
    }
  }
}

export const healthChecker = new HealthChecker();
