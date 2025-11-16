import { Router } from 'express';
import { proxyService } from '../services/proxyService';
import { asyncHandler } from '../middleware/errorHandler';
import { standardRateLimit, authRateLimit } from '../middleware/rateLimit';
import { validators, validate } from '../middleware/validator';

const router = Router();

/**
 * @route   POST /api/v1/newsletter/subscribe
 * @desc    Subscribe to newsletter
 * @access  Public
 */
router.post(
  '/subscribe',
  authRateLimit,
  validators.email,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'newsletter',
      path: '/api/subscribe',
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/newsletter/unsubscribe
 * @desc    Unsubscribe from newsletter
 * @access  Public
 */
router.post(
  '/unsubscribe',
  standardRateLimit,
  validators.email,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'newsletter',
      path: '/api/unsubscribe',
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   GET /api/v1/newsletter/status/:email
 * @desc    Check subscription status
 * @access  Public
 */
router.get(
  '/status/:email',
  standardRateLimit,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'newsletter',
      path: `/api/status/${req.params.email}`,
      method: 'GET',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

export default router;
