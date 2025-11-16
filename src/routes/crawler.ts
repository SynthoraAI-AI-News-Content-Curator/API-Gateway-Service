import { Router } from 'express';
import { proxyService } from '../services/proxyService';
import { asyncHandler } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { standardRateLimit } from '../middleware/rateLimit';

const router = Router();

router.use(standardRateLimit);

/**
 * @route   GET /api/v1/crawler/status
 * @desc    Get crawler service status
 * @access  Public
 */
router.get(
  '/status',
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'crawler',
      path: '/api/status',
      method: 'GET',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/crawler/trigger
 * @desc    Manually trigger crawler job
 * @access  Admin only
 */
router.post(
  '/trigger',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'crawler',
      path: '/api/scheduled/fetchAndSummarize',
      method: 'POST',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   GET /api/v1/crawler/history
 * @desc    Get crawler job history
 * @access  Admin only
 */
router.get(
  '/history',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'crawler',
      path: '/api/history',
      method: 'GET',
      queryParams: req.query,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

export default router;
