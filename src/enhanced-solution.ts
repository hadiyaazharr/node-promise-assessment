import * as http from 'http';
import * as url from 'url';
import { TitleResult } from './types';
import { extractTitle, generateHtmlResponse } from './utils';
import { config } from './config/environment';
import { SSRFProtection } from './security/ssrf-protection';
import { RetryManager } from './utils/retry';
import { CircuitBreakerManager } from './utils/circuit-breaker';
import { EnhancedHttpClient } from './utils/http-client';
import { getCache, memoryCache } from './utils/redis-cache';
import {
  recordTitleFetch,
  updateCircuitBreakerMetric,
  incrementSSRFBlocked,
  updateConnectionPoolMetrics,
  cacheHitRate,
} from './monitoring/metrics';

const PORT = config.port || 3000;

export class EnhancedTitleFetcher {
  public httpClient: EnhancedHttpClient;
  private redisCache: any;

  constructor() {
    this.httpClient = new EnhancedHttpClient();
    this.initializeCache();
  }

  private async initializeCache() {
    try {
      this.redisCache = await getCache();
    } catch (error) {
      console.warn('Redis unavailable, using in-memory cache');
      this.redisCache = null;
    }
  }

  private async getCachedResult(address: string): Promise<TitleResult | null> {
    // Try Redis first
    if (this.redisCache) {
      const cached = await this.redisCache.get(address);
      if (cached) {
        cacheHitRate.labels('redis').set(1);
        return cached;
      }
    }

    // Fallback to memory cache
    const memoryCached = memoryCache.get(address);
    if (memoryCached) {
      cacheHitRate.labels('memory').set(1);
      return memoryCached;
    }

    cacheHitRate.labels('miss').set(1);
    return null;
  }

  private async setCachedResult(address: string, result: TitleResult): Promise<void> {
    // Cache in both Redis and memory
    if (this.redisCache) {
      await this.redisCache.set(address, result, config.cache.ttl);
    }
    memoryCache.set(address, result, config.cache.ttl);
  }

  public async fetchTitle(address: string): Promise<TitleResult> {
    const startTime = Date.now();

    // Check cache first
    const cached = await this.getCachedResult(address);
    if (cached) {
      recordTitleFetch(address, !cached.error, (Date.now() - startTime) / 1000);
      return cached;
    }

    // SSRF protection
    const validation = await SSRFProtection.validateUrl(address);
    if (!validation.safe) {
      incrementSSRFBlocked(validation.reason || 'unknown');
      const result: TitleResult = {
        url: address,
        title: null,
        error: `Security: ${validation.reason}`,
      };
      await this.setCachedResult(address, result);
      recordTitleFetch(address, false, (Date.now() - startTime) / 1000);
      return result;
    }

    // Get circuit breaker for this domain
    const parsedUrl = new url.URL(address.startsWith('http') ? address : `https://${address}`);
    const domain = parsedUrl.hostname;
    const circuitBreaker = CircuitBreakerManager.getBreaker(domain);

    try {
      // Execute with circuit breaker
      const result = await circuitBreaker.execute(async () => {
        // Retry logic
        return await RetryManager.execute(
          async () => {
            const response = await this.httpClient.request(parsedUrl, {
              timeout: config.server.requestTimeout,
            });

            if (response.statusCode && response.statusCode >= 400) {
              throw new Error(`HTTP ${response.statusCode}`);
            }

            const title = extractTitle(response.data);
            const sanitizedTitle = title ? SSRFProtection.sanitizeTitle(title) : null;

            return {
              url: address,
              title: sanitizedTitle,
            };
          },
          {
            attempts: config.server.retryAttempts,
            delay: config.server.retryDelay,
            onRetry: (error, attempt) => {
              console.log(`Retry ${attempt} for ${address}: ${error.message}`);
            },
          }
        );
      });

      // Cache successful result
      await this.setCachedResult(address, result);
      
      // Update metrics
      updateCircuitBreakerMetric(domain, circuitBreaker.getState());
      recordTitleFetch(address, true, (Date.now() - startTime) / 1000);
      
      return result;
    } catch (error) {
      const result: TitleResult = {
        url: address,
        title: null,
        error: (error as Error).message,
      };

      // Cache error result with shorter TTL
      await this.setCachedResult(address, result);
      
      // Update metrics
      updateCircuitBreakerMetric(domain, circuitBreaker.getState());
      recordTitleFetch(address, false, (Date.now() - startTime) / 1000);
      
      return result;
    } finally {
      // Update connection pool metrics
      updateConnectionPoolMetrics(this.httpClient.getStats());
    }
  }

  public async fetchAllTitles(addresses: string[]): Promise<TitleResult[]> {
    // Limit concurrent requests
    const chunks: string[][] = [];
    for (let i = 0; i < addresses.length; i += config.server.maxConcurrentRequests) {
      chunks.push(addresses.slice(i, i + config.server.maxConcurrentRequests));
    }

    const results: TitleResult[] = [];
    
    for (const chunk of chunks) {
      const chunkResults = await Promise.all(
        chunk.map(address => this.fetchTitle(address))
      );
      results.push(...chunkResults);
    }

    return results;
  }
}

// Create enhanced server
const fetcher = new EnhancedTitleFetcher();

export const enhancedServer = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url || '', true);
  
  if (req.method === 'GET' && (parsedUrl.pathname === '/I/want/title' || parsedUrl.pathname === '/I/want/title/')) {
    const queryAddresses = parsedUrl.query.address;
    
    if (!queryAddresses) {
      res.writeHead(400, { 'Content-Type': 'text/html' });
      res.end('<html><body><h1>No addresses provided</h1></body></html>');
      return;
    }
    
    const addresses = Array.isArray(queryAddresses) ? queryAddresses : [queryAddresses];
    const stringAddresses = addresses.map(addr => String(addr));
    
    try {
      const results = await fetcher.fetchAllTitles(stringAddresses);
      const html = generateHtmlResponse(results);
      
      res.writeHead(200, { 
        'Content-Type': 'text/html',
        'X-Cache-Stats': JSON.stringify(memoryCache.getStats()),
      });
      res.end(html);
    } catch (error) {
      console.error('Request error:', error);
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
  } else if (parsedUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      status: 'healthy', 
      timestamp: Date.now(),
      cache: memoryCache.getStats(),
      connectionPool: fetcher.httpClient.getStats(),
      circuitBreakers: Array.from(CircuitBreakerManager.getAllMetrics()),
    }));
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
  }
});

if (require.main === module) {
  enhancedServer.listen(PORT, () => {
    console.log(`Enhanced server with all improvements running at http://localhost:${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/health`);
    console.log(`Try: http://localhost:${PORT}/I/want/title/?address=google.com&address=yahoo.com`);
  });
}