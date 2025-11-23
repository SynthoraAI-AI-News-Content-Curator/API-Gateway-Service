import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';
import { trace, context, SpanStatusCode, Span } from '@opentelemetry/api';
import { Request, Response, NextFunction } from 'express';
import { logger } from './logger';

const OTEL_ENABLED = process.env.OTEL_ENABLED === 'true';
const OTEL_ENDPOINT = process.env.OTEL_ENDPOINT || 'http://localhost:4318/v1/traces';
const SERVICE_NAME = process.env.SERVICE_NAME || 'api-gateway';
const SERVICE_VERSION = process.env.npm_package_version || '1.0.0';

let sdk: NodeSDK | null = null;

/**
 * Initialize OpenTelemetry SDK
 */
export const initializeTracing = () => {
  if (!OTEL_ENABLED) {
    logger.info('OpenTelemetry tracing is disabled');
    return;
  }

  try {
    const traceExporter = new OTLPTraceExporter({
      url: OTEL_ENDPOINT,
    });

    sdk = new NodeSDK({
      resource: new Resource({
        [SemanticResourceAttributes.SERVICE_NAME]: SERVICE_NAME,
        [SemanticResourceAttributes.SERVICE_VERSION]: SERVICE_VERSION,
        [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: process.env.NODE_ENV || 'development',
      }),
      traceExporter,
      instrumentations: [
        getNodeAutoInstrumentations({
          '@opentelemetry/instrumentation-fs': {
            enabled: false, // Disable fs instrumentation to reduce noise
          },
        }),
      ],
    });

    sdk.start();
    logger.info('OpenTelemetry tracing initialized', { endpoint: OTEL_ENDPOINT });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      try {
        await sdk?.shutdown();
        logger.info('OpenTelemetry SDK shut down successfully');
      } catch (error) {
        logger.error('Error shutting down OpenTelemetry SDK', error);
      }
    });
  } catch (error) {
    logger.error('Failed to initialize OpenTelemetry', error);
  }
};

/**
 * Get the tracer instance
 */
export const getTracer = () => {
  return trace.getTracer(SERVICE_NAME, SERVICE_VERSION);
};

/**
 * Create a span for an operation
 */
export const createSpan = (name: string, attributes?: Record<string, any>): Span => {
  const tracer = getTracer();
  const span = tracer.startSpan(name, {
    attributes,
  });

  return span;
};

/**
 * Tracing middleware for Express
 */
export const tracingMiddleware = (req: Request, res: Response, next: NextFunction) => {
  if (!OTEL_ENABLED) {
    return next();
  }

  const tracer = getTracer();

  // Extract trace context from headers
  const spanContext = trace.getSpanContext(context.active());

  // Create a new span for this request
  const span = tracer.startSpan(`${req.method} ${req.path}`, {
    attributes: {
      'http.method': req.method,
      'http.url': req.url,
      'http.target': req.path,
      'http.host': req.hostname,
      'http.scheme': req.protocol,
      'http.user_agent': req.headers['user-agent'] || '',
      'http.request_content_length': req.headers['content-length'] || 0,
      'net.peer.ip': req.ip || req.socket.remoteAddress,
      'http.route': req.route?.path || req.path,
    },
  });

  // Set span in context
  const ctx = trace.setSpan(context.active(), span);

  // Store context in request for later use
  (req as any).otelContext = ctx;
  (req as any).otelSpan = span;

  // End span when response finishes
  res.on('finish', () => {
    span.setAttributes({
      'http.status_code': res.statusCode,
      'http.response_content_length': res.getHeader('content-length') || 0,
    });

    // Set span status based on HTTP status code
    if (res.statusCode >= 500) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: `HTTP ${res.statusCode}`,
      });
    } else if (res.statusCode >= 400) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: `HTTP ${res.statusCode}`,
      });
    } else {
      span.setStatus({ code: SpanStatusCode.OK });
    }

    span.end();
  });

  // End span on error
  res.on('error', (error: Error) => {
    span.recordException(error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error.message,
    });
    span.end();
  });

  next();
};

/**
 * Trace a function execution
 */
export const traceFunction = async <T>(
  name: string,
  fn: () => Promise<T>,
  attributes?: Record<string, any>
): Promise<T> => {
  if (!OTEL_ENABLED) {
    return fn();
  }

  const tracer = getTracer();
  const span = tracer.startSpan(name, { attributes });

  try {
    const result = await context.with(trace.setSpan(context.active(), span), fn);
    span.setStatus({ code: SpanStatusCode.OK });
    return result;
  } catch (error) {
    span.recordException(error as Error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: (error as Error).message,
    });
    throw error;
  } finally {
    span.end();
  }
};

/**
 * Add event to current span
 */
export const addSpanEvent = (name: string, attributes?: Record<string, any>) => {
  if (!OTEL_ENABLED) return;

  const span = trace.getActiveSpan();
  if (span) {
    span.addEvent(name, attributes);
  }
};

/**
 * Set attribute on current span
 */
export const setSpanAttribute = (key: string, value: any) => {
  if (!OTEL_ENABLED) return;

  const span = trace.getActiveSpan();
  if (span) {
    span.setAttribute(key, value);
  }
};

/**
 * Record exception in current span
 */
export const recordException = (error: Error) => {
  if (!OTEL_ENABLED) return;

  const span = trace.getActiveSpan();
  if (span) {
    span.recordException(error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error.message,
    });
  }
};
