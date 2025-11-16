import { Router } from 'express';
import { proxyService } from '../services/proxyService';
import { asyncHandler } from '../middleware/errorHandler';
import { cache } from '../middleware/cache';
import { standardRateLimit } from '../middleware/rateLimit';
import { optionalAuth, authenticate } from '../middleware/auth';
import { validators, validate } from '../middleware/validator';
import { AuthRequest } from '../middleware/auth';

const router = Router();

// Apply rate limiting to all article routes
router.use(standardRateLimit);

/**
 * @route   GET /api/v1/articles
 * @desc    Get list of articles with pagination and filtering
 * @access  Public
 */
router.get(
  '/',
  cache({ ttl: 300 }), // Cache for 5 minutes
  validators.pagination,
  validators.source,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/articles',
      method: 'GET',
      queryParams: req.query,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   GET /api/v1/articles/:id
 * @desc    Get single article by ID
 * @access  Public
 */
router.get(
  '/:id',
  cache({ ttl: 600 }), // Cache for 10 minutes
  validators.articleId,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}`,
      method: 'GET',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/articles/:id/favorite
 * @desc    Add article to favorites
 * @access  Private
 */
router.post(
  '/:id/favorite',
  authenticate,
  validators.articleId,
  validate,
  asyncHandler(async (req: AuthRequest, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}/favorite`,
      method: 'POST',
      headers: {
        ...req.headers,
        'x-user-id': req.user?.id || '',
      } as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   DELETE /api/v1/articles/:id/favorite
 * @desc    Remove article from favorites
 * @access  Private
 */
router.delete(
  '/:id/favorite',
  authenticate,
  validators.articleId,
  validate,
  asyncHandler(async (req: AuthRequest, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}/favorite`,
      method: 'DELETE',
      headers: {
        ...req.headers,
        'x-user-id': req.user?.id || '',
      } as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   GET /api/v1/articles/:id/related
 * @desc    Get related articles using vector similarity
 * @access  Public
 */
router.get(
  '/:id/related',
  cache({ ttl: 1800 }), // Cache for 30 minutes
  validators.articleId,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}/related`,
      method: 'GET',
      queryParams: req.query,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/articles/:id/qa
 * @desc    Ask questions about an article (ArticleIQ)
 * @access  Public
 */
router.post(
  '/:id/qa',
  validators.articleId,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}/qa`,
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   GET /api/v1/articles/:id/bias-analysis
 * @desc    Get AI-powered bias analysis for an article
 * @access  Public
 */
router.get(
  '/:id/bias-analysis',
  cache({ ttl: 3600 }), // Cache for 1 hour
  validators.articleId,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}/bias-analysis`,
      method: 'GET',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/articles/:id/rate
 * @desc    Rate an article
 * @access  Private
 */
router.post(
  '/:id/rate',
  authenticate,
  validators.articleId,
  validate,
  asyncHandler(async (req: AuthRequest, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: `/api/articles/${req.params.id}/rate`,
      method: 'POST',
      body: req.body,
      headers: {
        ...req.headers,
        'x-user-id': req.user?.id || '',
      } as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

export default router;
