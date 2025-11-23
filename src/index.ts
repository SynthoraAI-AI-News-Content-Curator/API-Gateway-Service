import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { logger } from './utils/logger';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { requestId, responseTime } from './middleware/requestId';
import { sanitizeInput, contentSecurityPolicy, ddosProtection } from './middleware/security';
import { prometheusMiddleware, metricsHandler, redisConnectionStatus } from './utils/prometheus';
import { tracingMiddleware, initializeTracing } from './utils/tracing';
import { healthChecker } from './utils/healthCheck';
import { featureFlags, DEFAULT_FEATURE_FLAGS } from './utils/featureFlags';
import { validateConfig, printConfigSummary } from './config/validation';
import routes from './routes';
import { setupSwagger } from './config/swagger';
import { redisClient } from './config/redis';

// Load environment variables
dotenv.config();

// Validate configuration
try {
  validateConfig();
  printConfigSummary();
} catch (error) {
  logger.error('Configuration validation failed', error);
  process.exit(1);
}

// Initialize OpenTelemetry tracing
initializeTracing();

// Initialize feature flags
featureFlags.initialize(DEFAULT_FEATURE_FLAGS).catch((error) => {
  logger.error('Failed to initialize feature flags', error);
});

const app = express();
const PORT = process.env.PORT || 8080;
const HOST = process.env.HOST || '0.0.0.0';

// Trust proxy (for production behind load balancer)
app.set('trust proxy', 1);

// Request ID and correlation
app.use(requestId);
app.use(responseTime);

// OpenTelemetry tracing
app.use(tracingMiddleware);

// Prometheus metrics
app.use(prometheusMiddleware);

// Security middleware
app.use(helmet());
app.use(contentSecurityPolicy);

// DDoS protection
app.use(ddosProtection);

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Input sanitization
app.use(sanitizeInput);

// Compression middleware
app.use(compression());

// Request logging
app.use(requestLogger);

// Setup Swagger documentation
setupSwagger(app);

// Metrics endpoint (Prometheus)
app.get('/metrics', metricsHandler);

// Health check endpoints
app.get('/health', async (req, res) => {
  try {
    const health = await healthChecker.check();
    const statusCode = health.status === 'healthy' ? 200 : health.status === 'degraded' ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    logger.error('Health check failed', error);
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
    });
  }
});

// Kubernetes liveness probe
app.get('/health/liveness', async (req, res) => {
  const alive = await healthChecker.liveness();
  res.status(alive ? 200 : 503).json({ alive });
});

// Kubernetes readiness probe
app.get('/health/readiness', async (req, res) => {
  const ready = await healthChecker.readiness();
  res.status(ready ? 200 : 503).json({ ready });
});

// API routes
app.use('/api', routes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} not found`,
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Update Redis connection status metric
const updateRedisMetric = () => {
  redisConnectionStatus.set(redisClient.isOpen ? 1 : 0);
};

// Monitor Redis connection
redisClient.on('connect', () => {
  logger.info('Redis connected');
  updateRedisMetric();
});

redisClient.on('error', (error) => {
  logger.error('Redis error', error);
  updateRedisMetric();
});

redisClient.on('disconnect', () => {
  logger.warn('Redis disconnected');
  updateRedisMetric();
});

// Graceful shutdown
const gracefulShutdown = async () => {
  logger.info('Received shutdown signal, closing server gracefully...');

  try {
    // Stop accepting new connections
    server.close(() => {
      logger.info('HTTP server closed');
    });

    // Close Redis connection
    if (redisClient.isOpen) {
      await redisClient.quit();
      logger.info('Redis connection closed');
    }

    // Give time for ongoing requests to complete
    setTimeout(() => {
      logger.info('Graceful shutdown completed');
      process.exit(0);
    }, 10000); // 10 seconds grace period
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Uncaught exception handler
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception:', error);
  gracefulShutdown();
});

// Unhandled promise rejection handler
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection at:', promise, 'reason:', reason);
  gracefulShutdown();
});

// Start server
const server = app.listen(PORT, HOST, () => {
  logger.info(`🚀 SynthoraAI API Gateway is running on http://${HOST}:${PORT}`);
  logger.info(`📚 API Documentation available at http://${HOST}:${PORT}/api-docs`);
  logger.info(`🏥 Health check available at http://${HOST}:${PORT}/health`);
  logger.info(`📊 Metrics available at http://${HOST}:${PORT}/metrics`);
  logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`🔒 Security features enabled`);
  logger.info(`📈 Monitoring and tracing enabled`);
  updateRedisMetric();
});

export default server;
