import * as http from 'http';
import * as https from 'https';
import * as dns from 'dns';
import { promisify } from 'util';
import { LRUCache } from 'lru-cache';

const dnsLookup = promisify(dns.lookup);

// DNS Cache
class DNSCache {
  private cache: LRUCache<
    string,
    { address: string; family: number; expires: number }
  >;

  constructor(maxSize = 1000, ttl = 300000) {
    this.cache = new LRUCache({
      max: maxSize,
      ttl: ttl,
    });
  }

  async lookup(hostname: string): Promise<{ address: string; family: number }> {
    const cached = this.cache.get(hostname);

    if (cached && cached.expires > Date.now()) {
      return { address: cached.address, family: cached.family };
    }

    const result = await dnsLookup(hostname);

    this.cache.set(hostname, {
      address: result.address,
      family: result.family,
      expires: Date.now() + 300000, // 5 minutes
    });

    return result;
  }

  clear(): void {
    this.cache.clear();
  }
}

// Connection pooling agents
class ConnectionPool {
  private httpAgent: http.Agent;
  private httpsAgent: https.Agent;
  private dnsCache: DNSCache;

  constructor() {
    this.dnsCache = new DNSCache();

    const agentOptions = {
      keepAlive: true,
      keepAliveMsecs: 1000,
      maxSockets: 50,
      maxFreeSockets: 10,
      timeout: 60000,
      freeSocketTimeout: 30000,
      scheduling: 'fifo' as const,
    };

    this.httpAgent = new http.Agent(agentOptions);
    this.httpsAgent = new https.Agent({
      ...agentOptions,
      rejectUnauthorized: true,
    });

    // Override DNS lookup for agents
    const lookupFunction = async (
      hostname: string,
      _options: unknown,
      callback: (err: Error | null, address?: string, family?: number) => void
    ) => {
      try {
        const result = await this.dnsCache.lookup(hostname);
        callback(null, result.address, result.family);
      } catch (error) {
        callback(error as Error);
      }
    };

    (this.httpAgent as unknown as { lookup: typeof lookupFunction }).lookup =
      lookupFunction;
    (this.httpsAgent as unknown as { lookup: typeof lookupFunction }).lookup =
      lookupFunction;
  }

  getAgent(protocol: string): http.Agent | https.Agent {
    return protocol === 'https:' ? this.httpsAgent : this.httpAgent;
  }

  destroy(): void {
    this.httpAgent.destroy();
    this.httpsAgent.destroy();
    this.dnsCache.clear();
  }

  getStats() {
    return {
      http: {
        sockets: Object.keys(this.httpAgent.sockets).length,
        freeSockets: Object.keys(this.httpAgent.freeSockets).length,
        requests: Object.keys(this.httpAgent.requests).length,
      },
      https: {
        sockets: Object.keys(this.httpsAgent.sockets).length,
        freeSockets: Object.keys(this.httpsAgent.freeSockets).length,
        requests: Object.keys(this.httpsAgent.requests).length,
      },
    };
  }
}

// Singleton instance
let connectionPool: ConnectionPool;

export function getConnectionPool(): ConnectionPool {
  if (!connectionPool) {
    connectionPool = new ConnectionPool();
  }
  return connectionPool;
}

// Enhanced HTTP client with pooling
export class EnhancedHttpClient {
  private pool: ConnectionPool;

  constructor() {
    this.pool = getConnectionPool();
  }

  public request(
    url: URL,
    options: http.RequestOptions = {}
  ): Promise<{ data: string; statusCode?: number }> {
    return new Promise((resolve, reject) => {
      const client = url.protocol === 'https:' ? https : http;
      const agent = this.pool.getAgent(url.protocol);

      const requestOptions: http.RequestOptions = {
        ...options,
        agent,
        timeout: options.timeout || 5000,
      };

      const req = client.request(url, requestOptions, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          resolve({ data, statusCode: res.statusCode });
        });
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });

      req.end();
    });
  }

  public getStats() {
    return this.pool.getStats();
  }
}
