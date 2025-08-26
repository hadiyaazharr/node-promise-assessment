import * as client from 'prom-client';
import { config } from '../config/environment';
import * as http from 'http';

// Create a Registry
const register = new client.Registry();

// Add default metrics
client.collectDefaultMetrics({ register });

// Custom metrics
export const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
});

export const httpRequestTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
});

export const titleFetchDuration = new client.Histogram({
  name: 'title_fetch_duration_seconds',
  help: 'Duration of title fetch operations',
  labelNames: ['domain', 'success'],
  buckets: [0.5, 1, 2, 3, 4, 5, 10],
});

export const titleFetchTotal = new client.Counter({
  name: 'title_fetch_total',
  help: 'Total number of title fetch attempts',
  labelNames: ['domain', 'success'],
});

export const circuitBreakerState = new client.Gauge({
  name: 'circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=open, 2=half-open)',
  labelNames: ['domain'],
});

export const cacheHitRate = new client.Gauge({
  name: 'cache_hit_rate',
  help: 'Cache hit rate',
  labelNames: ['cache_type'],
});

export const rateLimitExceeded = new client.Counter({
  name: 'rate_limit_exceeded_total',
  help: 'Number of rate limit exceeded events',
  labelNames: ['ip'],
});

export const ssrfBlocked = new client.Counter({
  name: 'ssrf_blocked_total',
  help: 'Number of SSRF attempts blocked',
  labelNames: ['reason'],
});

export const connectionPoolStats = new client.Gauge({
  name: 'connection_pool_stats',
  help: 'Connection pool statistics',
  labelNames: ['protocol', 'type'],
});

// Register all custom metrics
register.registerMetric(httpRequestDuration);
register.registerMetric(httpRequestTotal);
register.registerMetric(titleFetchDuration);
register.registerMetric(titleFetchTotal);
register.registerMetric(circuitBreakerState);
register.registerMetric(cacheHitRate);
register.registerMetric(rateLimitExceeded);
register.registerMetric(ssrfBlocked);
register.registerMetric(connectionPoolStats);

// Metrics server
let metricsServer: http.Server | null = null;

export function startMetricsServer(): void {
  if (!config.monitoring.metricsEnabled || metricsServer) {
    return;
  }

  metricsServer = http.createServer(async (req, res) => {
    if (req.url === '/metrics') {
      res.setHeader('Content-Type', register.contentType);
      const metrics = await register.metrics();
      res.end(metrics);
    } else if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy', timestamp: Date.now() }));
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
  });

  metricsServer.listen(config.monitoring.metricsPort, () => {
    console.log(
      `Metrics server listening on port ${config.monitoring.metricsPort}`
    );
  });
}

export function stopMetricsServer(): void {
  if (metricsServer) {
    metricsServer.close();
    metricsServer = null;
  }
}

// Helper functions for recording metrics
export function recordHttpRequest(
  method: string,
  route: string,
  statusCode: number,
  duration: number
): void {
  httpRequestDuration
    .labels(method, route, statusCode.toString())
    .observe(duration);
  httpRequestTotal.labels(method, route, statusCode.toString()).inc();
}

export function recordTitleFetch(
  domain: string,
  success: boolean,
  duration: number
): void {
  titleFetchDuration.labels(domain, success.toString()).observe(duration);
  titleFetchTotal.labels(domain, success.toString()).inc();
}

export function updateCircuitBreakerMetric(
  domain: string,
  state: string
): void {
  let stateValue = 0;
  switch (state) {
    case 'OPEN':
      stateValue = 1;
      break;
    case 'HALF_OPEN':
      stateValue = 2;
      break;
  }
  circuitBreakerState.labels(domain).set(stateValue);
}

export function incrementRateLimitExceeded(ip: string): void {
  rateLimitExceeded.labels(ip).inc();
}

export function incrementSSRFBlocked(reason: string): void {
  ssrfBlocked.labels(reason).inc();
}

export function updateConnectionPoolMetrics(
  stats: Record<string, Record<string, number>>
): void {
  for (const [protocol, protocolStats] of Object.entries(stats)) {
    for (const [type, value] of Object.entries(protocolStats)) {
      connectionPoolStats.labels(protocol, type).set(value);
    }
  }
}
