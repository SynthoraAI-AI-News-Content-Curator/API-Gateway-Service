import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import { getServiceConfig, ServiceConfig } from '../config/services';
import { getCircuitBreaker } from '../utils/circuitBreaker';
import { logger } from '../utils/logger';
import { metricsCollector } from '../utils/metrics';

export interface ProxyOptions {
  service: string;
  path: string;
  method: string;
  headers?: Record<string, string>;
  body?: any;
  queryParams?: Record<string, any>;
  timeout?: number;
}

export class ProxyService {
  async forwardRequest(options: ProxyOptions): Promise<AxiosResponse> {
    const { service, path, method, headers, body, queryParams, timeout } = options;

    // Get service configuration
    const serviceConfig = getServiceConfig(service);

    // Get circuit breaker for this service
    const circuitBreaker = getCircuitBreaker(service);

    // Build request configuration
    const requestConfig: AxiosRequestConfig = {
      method: method as any,
      url: `${serviceConfig.url}${path}`,
      headers: {
        ...headers,
        'X-Forwarded-By': 'SynthoraAI-Gateway',
        'X-Service-Name': service,
      },
      params: queryParams,
      data: body,
      timeout: timeout || serviceConfig.timeout,
      validateStatus: () => true, // Don't throw on any status code
    };

    // Add service API key if configured
    if (serviceConfig.apiKey) {
      requestConfig.headers!['X-API-Key'] = serviceConfig.apiKey;
    }

    logger.info(`Proxying request to ${service}:`, {
      method,
      url: requestConfig.url,
      circuitState: circuitBreaker.getState(),
    });

    try {
      // Execute request through circuit breaker
      const response = await circuitBreaker.execute(async () => {
        return await this.executeWithRetry(requestConfig, serviceConfig.retries);
      });

      metricsCollector.recordServiceCall(service, true);

      logger.info(`Request to ${service} completed:`, {
        status: response.status,
        duration: response.headers['x-response-time'],
      });

      return response;
    } catch (error) {
      metricsCollector.recordServiceCall(service, false);

      logger.error(`Request to ${service} failed:`, {
        error: error instanceof Error ? error.message : 'Unknown error',
        circuitState: circuitBreaker.getState(),
      });

      throw error;
    }
  }

  private async executeWithRetry(
    config: AxiosRequestConfig,
    maxRetries: number
  ): Promise<AxiosResponse> {
    let lastError: any;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await axios(config);

        // Consider 5xx errors as failures that should be retried
        if (response.status >= 500 && attempt < maxRetries) {
          logger.warn(`Service returned ${response.status}, retrying... (attempt ${attempt + 1}/${maxRetries})`);
          await this.delay(Math.pow(2, attempt) * 1000); // Exponential backoff
          continue;
        }

        return response;
      } catch (error) {
        lastError = error;

        if (attempt < maxRetries) {
          logger.warn(`Request failed, retrying... (attempt ${attempt + 1}/${maxRetries}):`, {
            error: error instanceof Error ? error.message : 'Unknown error',
          });

          await this.delay(Math.pow(2, attempt) * 1000); // Exponential backoff
        }
      }
    }

    throw lastError;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async healthCheck(service: string): Promise<boolean> {
    try {
      const serviceConfig = getServiceConfig(service);
      const response = await axios.get(`${serviceConfig.url}/health`, {
        timeout: 5000,
        validateStatus: () => true,
      });

      return response.status === 200;
    } catch (error) {
      logger.error(`Health check failed for ${service}:`, error);
      return false;
    }
  }
}

export const proxyService = new ProxyService();
