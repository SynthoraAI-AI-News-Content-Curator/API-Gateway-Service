import { Router } from 'express';
import articlesRouter from './articles';
import authRouter from './auth';
import crawlerRouter from './crawler';
import newsletterRouter from './newsletter';
import metricsRouter from './metrics';
import adminRouter from './admin';

const router = Router();

// API version 1 routes
router.use('/v1/articles', articlesRouter);
router.use('/v1/auth', authRouter);
router.use('/v1/crawler', crawlerRouter);
router.use('/v1/newsletter', newsletterRouter);
router.use('/v1/metrics', metricsRouter);
router.use('/v1/admin', adminRouter);

// Default version (v1)
router.use('/articles', articlesRouter);
router.use('/auth', authRouter);
router.use('/crawler', crawlerRouter);
router.use('/newsletter', newsletterRouter);
router.use('/metrics', metricsRouter);
router.use('/admin', adminRouter);

// API info endpoint
router.get('/', (req, res) => {
  res.json({
    name: 'SynthoraAI API Gateway',
    version: '1.0.0',
    description: 'Production-ready API Gateway for SynthoraAI Content Curator',
    documentation: '/api-docs',
    endpoints: {
      articles: '/api/v1/articles',
      auth: '/api/v1/auth',
      crawler: '/api/v1/crawler',
      newsletter: '/api/v1/newsletter',
      metrics: '/api/v1/metrics',
      admin: '/api/v1/admin',
    },
    status: 'operational',
    timestamp: new Date().toISOString(),
  });
});

export default router;
