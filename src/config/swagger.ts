import { Express } from 'express';
import swaggerUi from 'swagger-ui-express';

const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'SynthoraAI API Gateway',
    version: '1.0.0',
    description: `
Production-ready API Gateway for the SynthoraAI Content Curator system.

## Features

- **Microservices Routing**: Routes requests to Backend, Crawler, and Newsletter services
- **Authentication**: JWT-based authentication and authorization
- **Rate Limiting**: Protects against abuse with configurable rate limits
- **Caching**: Redis-based caching for improved performance
- **Circuit Breaker**: Automatic failover and recovery for downstream services
- **Metrics**: Real-time performance monitoring and statistics
- **API Versioning**: Support for multiple API versions

## Authentication

Most endpoints require a JWT token. Include it in the Authorization header:

\`\`\`
Authorization: Bearer <your_token>
\`\`\`

## Rate Limits

- Standard endpoints: 100 requests per 15 minutes
- Auth endpoints: 5 requests per 15 minutes
- Public endpoints: 200 requests per 15 minutes
    `,
    contact: {
      name: 'SynthoraAI Team',
      email: 'hoangson091104@gmail.com',
      url: 'https://synthoraai.vercel.app',
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT',
    },
  },
  servers: [
    {
      url: 'http://localhost:8080',
      description: 'Development server',
    },
    {
      url: 'https://api.synthoraai.com',
      description: 'Production server',
    },
  ],
  tags: [
    {
      name: 'Articles',
      description: 'Article management and retrieval',
    },
    {
      name: 'Authentication',
      description: 'User authentication and authorization',
    },
    {
      name: 'Crawler',
      description: 'Crawler service management',
    },
    {
      name: 'Newsletter',
      description: 'Newsletter subscription management',
    },
    {
      name: 'Metrics',
      description: 'Gateway metrics and monitoring',
    },
    {
      name: 'Admin',
      description: 'Administrative functions',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      Article: {
        type: 'object',
        properties: {
          _id: {
            type: 'string',
            example: '64a1f2d3e4b5c6a7d8e9f0',
          },
          url: {
            type: 'string',
            format: 'uri',
            example: 'https://www.state.gov/press-release',
          },
          title: {
            type: 'string',
            example: 'Government Announces New Policy',
          },
          content: {
            type: 'string',
            example: 'Full article content...',
          },
          summary: {
            type: 'string',
            example: 'AI-generated summary...',
          },
          source: {
            type: 'string',
            example: 'state.gov',
          },
          topics: {
            type: 'array',
            items: {
              type: 'string',
            },
            example: ['government', 'policy'],
          },
          fetchedAt: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
      Error: {
        type: 'object',
        properties: {
          success: {
            type: 'boolean',
            example: false,
          },
          error: {
            type: 'string',
            example: 'Error',
          },
          message: {
            type: 'string',
            example: 'Error message',
          },
          timestamp: {
            type: 'string',
            format: 'date-time',
          },
        },
      },
    },
  },
  paths: {
    '/api/v1/articles': {
      get: {
        tags: ['Articles'],
        summary: 'Get list of articles',
        description: 'Retrieve a paginated list of articles with optional filtering',
        parameters: [
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', default: 1 },
          },
          {
            name: 'limit',
            in: 'query',
            schema: { type: 'integer', default: 20, maximum: 100 },
          },
          {
            name: 'source',
            in: 'query',
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: {
            description: 'Success',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    success: { type: 'boolean' },
                    data: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/Article' },
                    },
                    pagination: {
                      type: 'object',
                      properties: {
                        page: { type: 'integer' },
                        limit: { type: 'integer' },
                        total: { type: 'integer' },
                        pages: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/v1/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'User login',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', format: 'password' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Success',
          },
          401: {
            description: 'Unauthorized',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
        },
      },
    },
  },
};

export const setupSwagger = (app: Express): void => {
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerDocument, {
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'SynthoraAI API Gateway Documentation',
    })
  );
};
