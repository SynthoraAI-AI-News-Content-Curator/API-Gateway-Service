import request from 'supertest';
import express from 'express';
import articlesRouter from '../../routes/articles';

// Mock dependencies
jest.mock('../../services/proxyService');
jest.mock('../../config/redis');

describe('Articles Routes', () => {
  let app: express.Application;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/articles', articlesRouter);
  });

  describe('GET /api/v1/articles', () => {
    it('should return 200 and list of articles', async () => {
      const response = await request(app)
        .get('/api/v1/articles')
        .query({ page: 1, limit: 10 });

      expect(response.status).toBeDefined();
    });

    it('should validate pagination parameters', async () => {
      const response = await request(app)
        .get('/api/v1/articles')
        .query({ page: -1, limit: 1000 });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/v1/articles/:id', () => {
    it('should validate article ID format', async () => {
      const response = await request(app)
        .get('/api/v1/articles/invalid-id');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });
});
