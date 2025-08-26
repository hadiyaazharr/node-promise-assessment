export interface Config {
  port: number;
  timeout: number;
  maxConcurrentRequests: number;
  allowedDomains: string[];
  blockedDomains: string[];
  enableCaching: boolean;
  cacheTTL: number;
  enableRateLimiting: boolean;
  rateLimitWindow: number;
  rateLimitMax: number;
}

const defaultConfig: Config = {
  port: parseInt(process.env.PORT || '3001'),
  timeout: parseInt(process.env.REQUEST_TIMEOUT || '5000'),
  maxConcurrentRequests: parseInt(process.env.MAX_CONCURRENT_REQUESTS || '10'),
  allowedDomains: process.env.ALLOWED_DOMAINS?.split(',') || [],
  blockedDomains: process.env.BLOCKED_DOMAINS?.split(',') || [],
  enableCaching: process.env.ENABLE_CACHING === 'true',
  cacheTTL: parseInt(process.env.CACHE_TTL || '3600'),
  enableRateLimiting: process.env.ENABLE_RATE_LIMITING === 'true',
  rateLimitWindow: parseInt(process.env.RATE_LIMIT_WINDOW || '900000'), // 15 minutes
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '100'),
};

export const config: Config = { ...defaultConfig };

export function validateConfig(): void {
  if (config.timeout < 1000 || config.timeout > 30000) {
    throw new Error('Timeout must be between 1000ms and 30000ms');
  }
  
  if (config.maxConcurrentRequests < 1 || config.maxConcurrentRequests > 50) {
    throw new Error('Max concurrent requests must be between 1 and 50');
  }
  
  if (config.rateLimitMax < 1) {
    throw new Error('Rate limit max must be at least 1');
  }
}
