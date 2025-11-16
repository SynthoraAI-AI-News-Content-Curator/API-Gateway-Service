import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { invalidateCache } from '../middleware/cache';
import { proxyService } from '../services/proxyService';
import { logger } from '../utils/logger';

const router = Router();

// All admin routes require authentication and admin role
router.use(authenticate);
router.use(authorize('admin'));

/**
 * @route   GET /api/v1/admin/health
 * @desc    Get detailed health status of all services
 * @access  Admin only
 */
router.get(
  '/health',
  asyncHandler(async (req, res) => {
    const services = ['backend', 'crawler', 'newsletter'];
    const healthChecks = await Promise.allSettled(
      services.map(async (service) => ({
        service,
        healthy: await proxyService.healthCheck(service),
      }))
    );

    const results = healthChecks.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      }
      return {
        service: services[index],
        healthy: false,
        error: result.reason?.message || 'Unknown error',
      };
    });

    const allHealthy = results.every((r) => r.healthy);

    res.json({
      success: true,
      overall: allHealthy ? 'healthy' : 'degraded',
      services: results,
      timestamp: new Date().toISOString(),
    });
  })
);

/**
 * @route   POST /api/v1/admin/cache/invalidate
 * @desc    Invalidate cache entries by pattern
 * @access  Admin only
 */
router.post(
  '/cache/invalidate',
  asyncHandler(async (req, res) => {
    const { pattern = '*' } = req.body;
    const deleted = await invalidateCache(pattern);

    logger.info(`Admin cache invalidation: ${deleted} entries deleted (pattern: ${pattern})`);

    res.json({
      success: true,
      message: `Successfully invalidated ${deleted} cache entries`,
      pattern,
      deleted,
    });
  })
);

/**
 * @route   GET /api/v1/admin/logs
 * @desc    Get recent log entries
 * @access  Admin only
 */
router.get(
  '/logs',
  asyncHandler(async (req, res) => {
    const { level = 'info', limit = 100 } = req.query;

    // In a production environment, you would query your log storage
    // For now, return a placeholder response
    res.json({
      success: true,
      message: 'Log retrieval endpoint - implement log storage integration',
      params: { level, limit },
    });
  })
);

/**
 * @route   POST /api/v1/admin/services/:service/proxy
 * @desc    Make arbitrary requests to backend services
 * @access  Admin only
 */
router.post(
  '/services/:service/proxy',
  asyncHandler(async (req, res) => {
    const { service } = req.params;
    const { path, method = 'GET', body, queryParams } = req.body;

    if (!path) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: 'Path is required',
      });
    }

    const response = await proxyService.forwardRequest({
      service,
      path,
      method,
      body,
      queryParams,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

export default router;
