import { Request, Response } from 'express';
import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';

// Create a Registry to register the metrics
export const register = new Registry();

// Add default metrics (CPU, memory, etc.)
collectDefaultMetrics({ register, prefix: 'api_gateway_' });

// Custom metrics

// HTTP request counter
export const httpRequestCounter = new Counter({
  name: 'api_gateway_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

// HTTP request duration histogram
export const httpRequestDuration = new Histogram({
  name: 'api_gateway_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
  registers: [register],
});

// Active requests gauge
export const activeRequests = new Gauge({
  name: 'api_gateway_active_requests',
  help: 'Number of active requests being processed',
  registers: [register],
});

// Service call counter
export const serviceCallCounter = new Counter({
  name: 'api_gateway_service_calls_total',
  help: 'Total number of calls to backend services',
  labelNames: ['service', 'success'],
  registers: [register],
});

// Service call duration histogram
export const serviceCallDuration = new Histogram({
  name: 'api_gateway_service_call_duration_seconds',
  help: 'Duration of backend service calls in seconds',
  labelNames: ['service'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 30],
  registers: [register],
});

// Circuit breaker state gauge
export const circuitBreakerState = new Gauge({
  name: 'api_gateway_circuit_breaker_state',
  help: 'Circuit breaker state (0=CLOSED, 1=HALF_OPEN, 2=OPEN)',
  labelNames: ['service'],
  registers: [register],
});

// Cache hit/miss counter
export const cacheCounter = new Counter({
  name: 'api_gateway_cache_operations_total',
  help: 'Total number of cache operations',
  labelNames: ['operation', 'result'],
  registers: [register],
});

// Rate limit counter
export const rateLimitCounter = new Counter({
  name: 'api_gateway_rate_limit_hits_total',
  help: 'Total number of rate limit hits',
  labelNames: ['route'],
  registers: [register],
});

// Error counter
export const errorCounter = new Counter({
  name: 'api_gateway_errors_total',
  help: 'Total number of errors',
  labelNames: ['type', 'route'],
  registers: [register],
});

// Redis connection status gauge
export const redisConnectionStatus = new Gauge({
  name: 'api_gateway_redis_connection_status',
  help: 'Redis connection status (0=disconnected, 1=connected)',
  registers: [register],
});

// Data transfer metrics
export const dataTransferred = new Counter({
  name: 'api_gateway_data_transferred_bytes',
  help: 'Total bytes transferred',
  labelNames: ['direction'], // 'in' or 'out'
  registers: [register],
});

// Authentication metrics
export const authCounter = new Counter({
  name: 'api_gateway_auth_attempts_total',
  help: 'Total number of authentication attempts',
  labelNames: ['result'], // 'success' or 'failure'
  registers: [register],
});

/**
 * Prometheus metrics middleware
 */
export const prometheusMiddleware = (req: Request, res: Response, next: Function) => {
  const start = Date.now();

  // Increment active requests
  activeRequests.inc();

  // Track request size
  const requestSize = parseInt(req.headers['content-length'] || '0', 10);
  dataTransferred.inc({ direction: 'in' }, requestSize);

  res.on('finish', () => {
    // Decrement active requests
    activeRequests.dec();

    // Calculate duration
    const duration = (Date.now() - start) / 1000;

    // Get route pattern (remove IDs and query params)
    const route = req.route ? req.route.path : req.path;

    // Record metrics
    httpRequestCounter.inc({
      method: req.method,
      route,
      status_code: res.statusCode,
    });

    httpRequestDuration.observe(
      {
        method: req.method,
        route,
        status_code: res.statusCode,
      },
      duration
    );

    // Track response size
    const responseSize = parseInt(res.getHeader('content-length') as string || '0', 10);
    dataTransferred.inc({ direction: 'out' }, responseSize);

    // Track errors
    if (res.statusCode >= 400) {
      const errorType = res.statusCode >= 500 ? 'server_error' : 'client_error';
      errorCounter.inc({ type: errorType, route });
    }
  });

  next();
};

/**
 * Metrics endpoint handler
 */
export const metricsHandler = async (req: Request, res: Response) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
};
