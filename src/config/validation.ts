import { logger } from '../utils/logger';
import { ConfigurationError } from '../utils/errors';

export interface ConfigSchema {
  NODE_ENV: string;
  PORT: number;
  HOST: string;

  // Service URLs
  BACKEND_URL: string;
  CRAWLER_URL: string;
  NEWSLETTER_URL: string;

  // JWT
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;

  // Redis
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD?: string;
  REDIS_DB: number;

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX_REQUESTS: number;

  // CORS
  ALLOWED_ORIGINS: string;

  // Logging
  LOG_LEVEL: string;

  // Cache
  CACHE_TTL: number;
  CACHE_ENABLED: boolean;

  // OpenTelemetry
  OTEL_ENABLED: boolean;
  OTEL_ENDPOINT?: string;

  // Monitoring
  ENABLE_METRICS: boolean;
}

/**
 * Validate required environment variables
 */
export const validateConfig = (): ConfigSchema => {
  const errors: string[] = [];

  // Required variables
  const requiredVars = [
    'JWT_SECRET',
    'BACKEND_URL',
    'CRAWLER_URL',
    'NEWSLETTER_URL',
    'REDIS_HOST',
  ];

  for (const varName of requiredVars) {
    if (!process.env[varName]) {
      errors.push(`Missing required environment variable: ${varName}`);
    }
  }

  // Validate NODE_ENV
  const nodeEnv = process.env.NODE_ENV || 'development';
  const validEnvironments = ['development', 'staging', 'production', 'test'];
  if (!validEnvironments.includes(nodeEnv)) {
    errors.push(`Invalid NODE_ENV: ${nodeEnv}. Must be one of: ${validEnvironments.join(', ')}`);
  }

  // Validate PORT
  const port = parseInt(process.env.PORT || '8080', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    errors.push(`Invalid PORT: ${process.env.PORT}. Must be between 1 and 65535`);
  }

  // Validate Redis port
  const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
  if (isNaN(redisPort) || redisPort < 1 || redisPort > 65535) {
    errors.push(`Invalid REDIS_PORT: ${process.env.REDIS_PORT}. Must be between 1 and 65535`);
  }

  // Validate URLs
  const urls = ['BACKEND_URL', 'CRAWLER_URL', 'NEWSLETTER_URL'];
  for (const urlVar of urls) {
    const url = process.env[urlVar];
    if (url && !isValidUrl(url)) {
      errors.push(`Invalid URL for ${urlVar}: ${url}`);
    }
  }

  // Validate JWT secret strength (in production)
  if (nodeEnv === 'production') {
    const jwtSecret = process.env.JWT_SECRET || '';
    if (jwtSecret.length < 32) {
      errors.push('JWT_SECRET must be at least 32 characters long in production');
    }
    if (jwtSecret.includes('change-this') || jwtSecret.includes('your-secret')) {
      errors.push('JWT_SECRET appears to be a default value. Please use a secure secret in production');
    }
  }

  // Validate log level
  const logLevel = process.env.LOG_LEVEL || 'info';
  const validLogLevels = ['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly'];
  if (!validLogLevels.includes(logLevel)) {
    errors.push(`Invalid LOG_LEVEL: ${logLevel}. Must be one of: ${validLogLevels.join(', ')}`);
  }

  // Validate rate limiting
  const rateLimitWindow = parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10);
  if (isNaN(rateLimitWindow) || rateLimitWindow < 1000) {
    errors.push(`Invalid RATE_LIMIT_WINDOW_MS: ${process.env.RATE_LIMIT_WINDOW_MS}. Must be at least 1000ms`);
  }

  const rateLimitMax = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10);
  if (isNaN(rateLimitMax) || rateLimitMax < 1) {
    errors.push(`Invalid RATE_LIMIT_MAX_REQUESTS: ${process.env.RATE_LIMIT_MAX_REQUESTS}. Must be at least 1`);
  }

  // If there are errors, throw configuration error
  if (errors.length > 0) {
    const errorMessage = `Configuration validation failed:\n${errors.map(e => `  - ${e}`).join('\n')}`;
    logger.error(errorMessage);
    throw new ConfigurationError(errorMessage, { errors });
  }

  // Return validated config
  const config: ConfigSchema = {
    NODE_ENV: nodeEnv,
    PORT: port,
    HOST: process.env.HOST || '0.0.0.0',

    BACKEND_URL: process.env.BACKEND_URL!,
    CRAWLER_URL: process.env.CRAWLER_URL!,
    NEWSLETTER_URL: process.env.NEWSLETTER_URL!,

    JWT_SECRET: process.env.JWT_SECRET!,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',

    REDIS_HOST: process.env.REDIS_HOST!,
    REDIS_PORT: redisPort,
    REDIS_PASSWORD: process.env.REDIS_PASSWORD,
    REDIS_DB: parseInt(process.env.REDIS_DB || '0', 10),

    RATE_LIMIT_WINDOW_MS: rateLimitWindow,
    RATE_LIMIT_MAX_REQUESTS: rateLimitMax,

    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || 'http://localhost:3000',

    LOG_LEVEL: logLevel,

    CACHE_TTL: parseInt(process.env.CACHE_TTL || '300', 10),
    CACHE_ENABLED: process.env.CACHE_ENABLED !== 'false',

    OTEL_ENABLED: process.env.OTEL_ENABLED === 'true',
    OTEL_ENDPOINT: process.env.OTEL_ENDPOINT,

    ENABLE_METRICS: process.env.ENABLE_METRICS !== 'false',
  };

  logger.info('Configuration validated successfully', {
    environment: config.NODE_ENV,
    port: config.PORT,
    metricsEnabled: config.ENABLE_METRICS,
    cacheEnabled: config.CACHE_ENABLED,
    tracingEnabled: config.OTEL_ENABLED,
  });

  return config;
};

/**
 * Validate URL format
 */
function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Get configuration value with type safety
 */
export const getConfig = <K extends keyof ConfigSchema>(key: K): ConfigSchema[K] => {
  const config = validateConfig();
  return config[key];
};

/**
 * Print configuration summary (for debugging)
 */
export const printConfigSummary = () => {
  const config = validateConfig();

  logger.info('=== Configuration Summary ===');
  logger.info(`Environment: ${config.NODE_ENV}`);
  logger.info(`Server: ${config.HOST}:${config.PORT}`);
  logger.info(`Redis: ${config.REDIS_HOST}:${config.REDIS_PORT}`);
  logger.info(`Cache: ${config.CACHE_ENABLED ? 'Enabled' : 'Disabled'} (TTL: ${config.CACHE_TTL}s)`);
  logger.info(`Metrics: ${config.ENABLE_METRICS ? 'Enabled' : 'Disabled'}`);
  logger.info(`Tracing: ${config.OTEL_ENABLED ? 'Enabled' : 'Disabled'}`);
  logger.info(`Rate Limit: ${config.RATE_LIMIT_MAX_REQUESTS} requests per ${config.RATE_LIMIT_WINDOW_MS}ms`);
  logger.info(`Log Level: ${config.LOG_LEVEL}`);
  logger.info('============================');
};
