/**
 * Base error class for all application errors
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly code?: string;
  public readonly details?: any;

  constructor(
    message: string,
    statusCode: number = 500,
    isOperational: boolean = true,
    code?: string,
    details?: any
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);

    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.code = code;
    this.details = details;

    Error.captureStackTrace(this);
  }
}

/**
 * 400 Bad Request
 */
export class BadRequestError extends AppError {
  constructor(message: string = 'Bad Request', details?: any) {
    super(message, 400, true, 'BAD_REQUEST', details);
  }
}

/**
 * 401 Unauthorized
 */
export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized', details?: any) {
    super(message, 401, true, 'UNAUTHORIZED', details);
  }
}

/**
 * 403 Forbidden
 */
export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden', details?: any) {
    super(message, 403, true, 'FORBIDDEN', details);
  }
}

/**
 * 404 Not Found
 */
export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found', details?: any) {
    super(message, 404, true, 'NOT_FOUND', details);
  }
}

/**
 * 409 Conflict
 */
export class ConflictError extends AppError {
  constructor(message: string = 'Conflict', details?: any) {
    super(message, 409, true, 'CONFLICT', details);
  }
}

/**
 * 422 Unprocessable Entity
 */
export class ValidationError extends AppError {
  constructor(message: string = 'Validation failed', details?: any) {
    super(message, 422, true, 'VALIDATION_ERROR', details);
  }
}

/**
 * 429 Too Many Requests
 */
export class RateLimitError extends AppError {
  public readonly retryAfter?: number;

  constructor(message: string = 'Too many requests', retryAfter?: number, details?: any) {
    super(message, 429, true, 'RATE_LIMIT_EXCEEDED', details);
    this.retryAfter = retryAfter;
  }
}

/**
 * 500 Internal Server Error
 */
export class InternalServerError extends AppError {
  constructor(message: string = 'Internal server error', details?: any) {
    super(message, 500, true, 'INTERNAL_SERVER_ERROR', details);
  }
}

/**
 * 502 Bad Gateway
 */
export class BadGatewayError extends AppError {
  constructor(message: string = 'Bad gateway', details?: any) {
    super(message, 502, true, 'BAD_GATEWAY', details);
  }
}

/**
 * 503 Service Unavailable
 */
export class ServiceUnavailableError extends AppError {
  constructor(message: string = 'Service unavailable', details?: any) {
    super(message, 503, true, 'SERVICE_UNAVAILABLE', details);
  }
}

/**
 * 504 Gateway Timeout
 */
export class GatewayTimeoutError extends AppError {
  constructor(message: string = 'Gateway timeout', details?: any) {
    super(message, 504, true, 'GATEWAY_TIMEOUT', details);
  }
}

/**
 * Circuit breaker error
 */
export class CircuitBreakerError extends AppError {
  constructor(service: string, details?: any) {
    super(
      `Circuit breaker is open for service: ${service}`,
      503,
      true,
      'CIRCUIT_BREAKER_OPEN',
      details
    );
  }
}

/**
 * Service timeout error
 */
export class ServiceTimeoutError extends AppError {
  constructor(service: string, timeout: number, details?: any) {
    super(
      `Service ${service} timed out after ${timeout}ms`,
      504,
      true,
      'SERVICE_TIMEOUT',
      details
    );
  }
}

/**
 * Database error
 */
export class DatabaseError extends AppError {
  constructor(message: string = 'Database error', details?: any) {
    super(message, 500, true, 'DATABASE_ERROR', details);
  }
}

/**
 * Cache error
 */
export class CacheError extends AppError {
  constructor(message: string = 'Cache error', details?: any) {
    super(message, 500, true, 'CACHE_ERROR', details);
  }
}

/**
 * Configuration error
 */
export class ConfigurationError extends AppError {
  constructor(message: string = 'Configuration error', details?: any) {
    super(message, 500, false, 'CONFIGURATION_ERROR', details);
  }
}

/**
 * External API error
 */
export class ExternalAPIError extends AppError {
  public readonly service: string;
  public readonly originalStatus?: number;

  constructor(
    service: string,
    message: string,
    originalStatus?: number,
    details?: any
  ) {
    super(
      `External API error from ${service}: ${message}`,
      502,
      true,
      'EXTERNAL_API_ERROR',
      details
    );
    this.service = service;
    this.originalStatus = originalStatus;
  }
}

/**
 * Check if error is operational (safe to expose to client)
 */
export const isOperationalError = (error: Error): boolean => {
  if (error instanceof AppError) {
    return error.isOperational;
  }
  return false;
};

/**
 * Format error for API response
 */
export const formatErrorResponse = (error: Error, includeStack: boolean = false) => {
  if (error instanceof AppError) {
    const response: any = {
      success: false,
      error: error.code || 'ERROR',
      message: error.message,
      timestamp: new Date().toISOString(),
    };

    if (error.details) {
      response.details = error.details;
    }

    if (error instanceof RateLimitError && error.retryAfter) {
      response.retryAfter = error.retryAfter;
    }

    if (includeStack && error.stack) {
      response.stack = error.stack;
    }

    return response;
  }

  // Generic error response
  return {
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: includeStack ? error.message : 'An unexpected error occurred',
    timestamp: new Date().toISOString(),
    ...(includeStack && error.stack ? { stack: error.stack } : {}),
  };
};
