import { Router } from 'express';
import { proxyService } from '../services/proxyService';
import { asyncHandler } from '../middleware/errorHandler';
import { authRateLimit } from '../middleware/rateLimit';
import { validators, validate } from '../middleware/validator';
import { authenticate } from '../middleware/auth';
import { AuthRequest } from '../middleware/auth';

const router = Router();

/**
 * @route   POST /api/v1/auth/register
 * @desc    Register a new user
 * @access  Public
 */
router.post(
  '/register',
  authRateLimit,
  validators.email,
  validators.password,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/register',
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/auth/login
 * @desc    Login user and return JWT token
 * @access  Public
 */
router.post(
  '/login',
  authRateLimit,
  validators.email,
  validators.password,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/login',
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/logout',
      method: 'POST',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/me',
      method: 'GET',
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   PUT /api/v1/auth/me
 * @desc    Update current user profile
 * @access  Private
 */
router.put(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/me',
      method: 'PUT',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/auth/forgot-password
 * @desc    Request password reset
 * @access  Public
 */
router.post(
  '/forgot-password',
  authRateLimit,
  validators.email,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/forgot-password',
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

/**
 * @route   POST /api/v1/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post(
  '/reset-password',
  authRateLimit,
  validators.password,
  validate,
  asyncHandler(async (req, res) => {
    const response = await proxyService.forwardRequest({
      service: 'backend',
      path: '/api/auth/reset-password',
      method: 'POST',
      body: req.body,
      headers: req.headers as Record<string, string>,
    });

    res.status(response.status).json(response.data);
  })
);

export default router;
