import { Request, Response, NextFunction } from 'express';
import { logger } from './logger';

interface MetricData {
  count: number;
  totalDuration: number;
  minDuration: number;
  maxDuration: number;
  errors: number;
  lastUpdated: Date;
}

class MetricsCollector {
  private metrics: Map<string, MetricData> = new Map();
  private requestCounts: Map<string, number> = new Map();
  private errorCounts: Map<string, number> = new Map();

  recordRequest(endpoint: string, duration: number, isError: boolean = false): void {
    const key = endpoint;

    if (!this.metrics.has(key)) {
      this.metrics.set(key, {
        count: 0,
        totalDuration: 0,
        minDuration: Infinity,
        maxDuration: 0,
        errors: 0,
        lastUpdated: new Date(),
      });
    }

    const metric = this.metrics.get(key)!;
    metric.count++;
    metric.totalDuration += duration;
    metric.minDuration = Math.min(metric.minDuration, duration);
    metric.maxDuration = Math.max(metric.maxDuration, duration);
    metric.lastUpdated = new Date();

    if (isError) {
      metric.errors++;
    }
  }

  recordServiceCall(service: string, success: boolean): void {
    const key = `service:${service}`;
    const count = this.requestCounts.get(key) || 0;
    this.requestCounts.set(key, count + 1);

    if (!success) {
      const errorCount = this.errorCounts.get(key) || 0;
      this.errorCounts.set(key, errorCount + 1);
    }
  }

  getMetrics(): Record<string, any> {
    const result: Record<string, any> = {
      endpoints: {},
      services: {},
      summary: {
        totalRequests: 0,
        totalErrors: 0,
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
    };

    // Endpoint metrics
    for (const [endpoint, data] of this.metrics.entries()) {
      const avgDuration = data.count > 0 ? data.totalDuration / data.count : 0;
      const errorRate = data.count > 0 ? (data.errors / data.count) * 100 : 0;

      result.endpoints[endpoint] = {
        requests: data.count,
        averageResponseTime: Math.round(avgDuration),
        minResponseTime: data.minDuration === Infinity ? 0 : Math.round(data.minDuration),
        maxResponseTime: Math.round(data.maxDuration),
        errors: data.errors,
        errorRate: `${errorRate.toFixed(2)}%`,
        lastUpdated: data.lastUpdated,
      };

      result.summary.totalRequests += data.count;
      result.summary.totalErrors += data.errors;
    }

    // Service metrics
    for (const [service, count] of this.requestCounts.entries()) {
      const serviceName = service.replace('service:', '');
      const errors = this.errorCounts.get(service) || 0;
      const successRate = count > 0 ? ((count - errors) / count) * 100 : 0;

      result.services[serviceName] = {
        totalCalls: count,
        errors,
        successRate: `${successRate.toFixed(2)}%`,
      };
    }

    return result;
  }

  reset(): void {
    this.metrics.clear();
    this.requestCounts.clear();
    this.errorCounts.clear();
    logger.info('Metrics reset');
  }
}

export const metricsCollector = new MetricsCollector();

export const metricsMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const endpoint = `${req.method} ${req.route?.path || req.path}`;
    const isError = res.statusCode >= 400;

    metricsCollector.recordRequest(endpoint, duration, isError);

    // Add response time header
    res.setHeader('X-Response-Time', duration);
  });

  next();
};
