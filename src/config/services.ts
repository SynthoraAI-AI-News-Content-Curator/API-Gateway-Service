export interface ServiceConfig {
  name: string;
  url: string;
  timeout: number;
  retries: number;
  apiKey?: string;
}

export const services: Record<string, ServiceConfig> = {
  backend: {
    name: 'Backend API',
    url: process.env.BACKEND_URL || 'https://ai-content-curator-backend.vercel.app',
    timeout: 30000,
    retries: 3,
    apiKey: process.env.BACKEND_API_KEY,
  },
  crawler: {
    name: 'Crawler Service',
    url: process.env.CRAWLER_URL || 'https://ai-content-curator-crawler.vercel.app',
    timeout: 60000,
    retries: 2,
    apiKey: process.env.CRAWLER_API_KEY,
  },
  newsletter: {
    name: 'Newsletter Service',
    url: process.env.NEWSLETTER_URL || 'https://ai-content-curator-newsletters.vercel.app',
    timeout: 30000,
    retries: 3,
    apiKey: process.env.NEWSLETTER_API_KEY,
  },
};

export const getServiceConfig = (serviceName: string): ServiceConfig => {
  const config = services[serviceName];
  if (!config) {
    throw new Error(`Service configuration not found for: ${serviceName}`);
  }
  return config;
};
