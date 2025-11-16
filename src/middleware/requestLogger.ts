import morgan from 'morgan';
import { logger } from '../utils/logger';

// Create a stream object with a 'write' function for morgan
const stream = {
  write: (message: string) => {
    logger.info(message.trim());
  },
};

// Define custom token for response time
morgan.token('response-time-ms', (req, res) => {
  const responseTime = res.getHeader('X-Response-Time');
  return responseTime ? `${responseTime}ms` : '-';
});

// Custom format
const format = ':remote-addr - :method :url :status :res[content-length] - :response-time ms';

// Create the middleware
export const requestLogger = morgan(format, {
  stream,
  skip: (req) => {
    // Skip logging for health check endpoint
    return req.url === '/health';
  },
});
