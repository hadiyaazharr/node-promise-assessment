import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

interface EnvironmentConfig {
  nodeEnv: string;
  port: number;
  server: {
    requestTimeout: number;
    maxConcurrentRequests: number;
    retryAttempts: number;
    retryDelay: number;
  };
  security: {
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
    apiKeyRequired: boolean;
    allowedDomains: string[];
  };
  cache: {
    enabled: boolean;
    ttl: number;
    redisUrl: string;
  };
  monitoring: {
    metricsEnabled: boolean;
    metricsPort: number;
    logLevel: string;
  };
  circuitBreaker: {
    errorThreshold: number;
    timeout: number;
    buckets: number;
  };
}

export const config: EnvironmentConfig = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  server: {
    requestTimeout: parseInt(process.env.REQUEST_TIMEOUT || '5000', 10),
    maxConcurrentRequests: parseInt(
      process.env.MAX_CONCURRENT_REQUESTS || '10',
      10
    ),
    retryAttempts: parseInt(process.env.RETRY_ATTEMPTS || '3', 10),
    retryDelay: parseInt(process.env.RETRY_DELAY || '1000', 10),
  },
  security: {
    rateLimitWindowMs: parseInt(
      process.env.RATE_LIMIT_WINDOW_MS || '60000',
      10
    ),
    rateLimitMaxRequests: parseInt(
      process.env.RATE_LIMIT_MAX_REQUESTS || '100',
      10
    ),
    apiKeyRequired: process.env.API_KEY_REQUIRED === 'true',
    allowedDomains: process.env.ALLOWED_DOMAINS?.split(',') || ['*'],
  },
  cache: {
    enabled: process.env.CACHE_ENABLED !== 'false',
    ttl: parseInt(process.env.CACHE_TTL || '3600', 10),
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  monitoring: {
    metricsEnabled: process.env.METRICS_ENABLED !== 'false',
    metricsPort: parseInt(process.env.METRICS_PORT || '9090', 10),
    logLevel: process.env.LOG_LEVEL || 'info',
  },
  circuitBreaker: {
    errorThreshold: parseFloat(process.env.CIRCUIT_BREAKER_THRESHOLD || '0.5'),
    timeout: parseInt(process.env.CIRCUIT_BREAKER_TIMEOUT || '60000', 10),
    buckets: parseInt(process.env.CIRCUIT_BREAKER_BUCKETS || '10', 10),
  },
};

export default config;
