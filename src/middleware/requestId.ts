import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export interface RequestWithId extends Request {
  id: string;
  startTime: number;
}

/**
 * Request ID middleware
 * Adds a unique ID to each request for tracking and correlation across services
 */
export const requestId = (req: RequestWithId, res: Response, next: NextFunction) => {
  // Use existing request ID if provided, otherwise generate new one
  const id = (req.headers['x-request-id'] as string) || uuidv4();

  req.id = id;
  req.startTime = Date.now();

  // Set request ID in response headers
  res.setHeader('X-Request-ID', id);

  // Add correlation ID support for distributed tracing
  const correlationId = (req.headers['x-correlation-id'] as string) || id;
  res.setHeader('X-Correlation-ID', correlationId);

  next();
};

/**
 * Response time tracking middleware
 */
export const responseTime = (req: RequestWithId, res: Response, next: NextFunction) => {
  res.on('finish', () => {
    const duration = Date.now() - (req.startTime || Date.now());
    res.setHeader('X-Response-Time', `${duration}ms`);
  });

  next();
};
