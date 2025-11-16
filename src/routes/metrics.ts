import { Router } from 'express';
import { metricsCollector } from '../utils/metrics';
import { getAllCircuitBreakers } from '../utils/circuitBreaker';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

/**
 * @route   GET /api/v1/metrics
 * @desc    Get gateway metrics and statistics
 * @access  Admin only
 */
router.get(
  '/',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const metrics = metricsCollector.getMetrics();

    res.json({
      success: true,
      data: metrics,
    });
  })
);

/**
 * @route   GET /api/v1/metrics/circuit-breakers
 * @desc    Get circuit breaker status for all services
 * @access  Admin only
 */
router.get(
  '/circuit-breakers',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const breakers = getAllCircuitBreakers();
    const status: Record<string, any> = {};

    breakers.forEach((breaker, name) => {
      status[name] = breaker.getStats();
    });

    res.json({
      success: true,
      data: status,
    });
  })
);

/**
 * @route   POST /api/v1/metrics/reset
 * @desc    Reset all metrics
 * @access  Admin only
 */
router.post(
  '/reset',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    metricsCollector.reset();

    res.json({
      success: true,
      message: 'Metrics reset successfully',
    });
  })
);

/**
 * @route   POST /api/v1/metrics/circuit-breakers/:service/reset
 * @desc    Reset circuit breaker for a specific service
 * @access  Admin only
 */
router.post(
  '/circuit-breakers/:service/reset',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const { service } = req.params;
    const breakers = getAllCircuitBreakers();
    const breaker = breakers.get(service);

    if (!breaker) {
      return res.status(404).json({
        success: false,
        error: 'Not Found',
        message: `Circuit breaker not found for service: ${service}`,
      });
    }

    breaker.reset();

    res.json({
      success: true,
      message: `Circuit breaker reset for service: ${service}`,
      data: breaker.getStats(),
    });
  })
);

export default router;
