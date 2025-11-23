import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const requestDuration = new Trend('request_duration');
const requestCount = new Counter('request_count');

// Test configuration
export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Ramp up to 50 users
    { duration: '5m', target: 50 },   // Stay at 50 users
    { duration: '2m', target: 100 },  // Ramp up to 100 users
    { duration: '5m', target: 100 },  // Stay at 100 users
    { duration: '2m', target: 200 },  // Ramp up to 200 users
    { duration: '5m', target: 200 },  // Stay at 200 users
    { duration: '5m', target: 0 },    // Ramp down to 0 users
  ],
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'], // 95% of requests should be below 500ms
    http_req_failed: ['rate<0.05'],                  // Error rate should be less than 5%
    errors: ['rate<0.05'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const scenarios = [
    testHealthCheck,
    testArticlesList,
    testArticleDetails,
    testMetrics,
  ];

  // Randomly select a scenario
  const scenario = scenarios[Math.floor(Math.random() * scenarios.length)];
  scenario();

  sleep(1);
}

function testHealthCheck() {
  const startTime = Date.now();
  const res = http.get(`${BASE_URL}/health`);
  const duration = Date.now() - startTime;

  requestCount.add(1);
  requestDuration.add(duration);

  const success = check(res, {
    'health check status is 200': (r) => r.status === 200,
    'health check has status field': (r) => JSON.parse(r.body).status !== undefined,
  });

  errorRate.add(!success);
}

function testArticlesList() {
  const startTime = Date.now();
  const res = http.get(`${BASE_URL}/api/v1/articles?page=1&limit=20`);
  const duration = Date.now() - startTime;

  requestCount.add(1);
  requestDuration.add(duration);

  const success = check(res, {
    'articles list status is 200': (r) => r.status === 200,
    'articles list has data': (r) => JSON.parse(r.body).data !== undefined,
  });

  errorRate.add(!success);
}

function testArticleDetails() {
  const articleId = Math.floor(Math.random() * 100) + 1;
  const startTime = Date.now();
  const res = http.get(`${BASE_URL}/api/v1/articles/${articleId}`);
  const duration = Date.now() - startTime;

  requestCount.add(1);
  requestDuration.add(duration);

  const success = check(res, {
    'article details status is 200 or 404': (r) => r.status === 200 || r.status === 404,
  });

  errorRate.add(!success);
}

function testMetrics() {
  const params = {
    headers: {
      'Authorization': `Bearer ${__ENV.ADMIN_TOKEN || 'test-token'}`,
    },
  };

  const startTime = Date.now();
  const res = http.get(`${BASE_URL}/api/v1/metrics`, params);
  const duration = Date.now() - startTime;

  requestCount.add(1);
  requestDuration.add(duration);

  const success = check(res, {
    'metrics status is 200 or 401': (r) => r.status === 200 || r.status === 401,
  });

  errorRate.add(!success);
}

export function handleSummary(data) {
  return {
    'summary.json': JSON.stringify(data),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}

function textSummary(data, options) {
  const indent = options.indent || '';
  const enableColors = options.enableColors || false;

  let summary = '\n';
  summary += `${indent}Test Summary:\n`;
  summary += `${indent}  Total Requests: ${data.metrics.http_reqs.values.count}\n`;
  summary += `${indent}  Request Rate: ${data.metrics.http_reqs.values.rate.toFixed(2)}/s\n`;
  summary += `${indent}  Request Duration (avg): ${data.metrics.http_req_duration.values.avg.toFixed(2)}ms\n`;
  summary += `${indent}  Request Duration (p95): ${data.metrics.http_req_duration.values['p(95)'].toFixed(2)}ms\n`;
  summary += `${indent}  Request Duration (p99): ${data.metrics.http_req_duration.values['p(99)'].toFixed(2)}ms\n`;
  summary += `${indent}  Error Rate: ${(data.metrics.http_req_failed.values.rate * 100).toFixed(2)}%\n`;

  return summary;
}
