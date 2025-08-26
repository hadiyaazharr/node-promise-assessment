import { createClient, RedisClientType } from 'redis';
import { config } from '../config/environment';
import { TitleResult } from '../types';

export class RedisCache {
  private client: RedisClientType | null = null;
  private isConnected = false;
  private connectionPromise: Promise<void> | null = null;

  async connect(): Promise<void> {
    if (this.isConnected || !config.cache.enabled) {
      return;
    }

    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    this.connectionPromise = this._connect();
    return this.connectionPromise;
  }

  private async _connect(): Promise<void> {
    try {
      this.client = createClient({
        url: config.cache.redisUrl,
        socket: {
          connectTimeout: 5000,
          reconnectStrategy: (retries) => {
            if (retries > 10) {
              console.error('Redis: Max reconnection attempts reached');
              return new Error('Max reconnection attempts reached');
            }
            return Math.min(retries * 100, 3000);
          },
        },
      });

      this.client.on('error', (err) => {
        console.error('Redis Client Error:', err);
        this.isConnected = false;
      });

      this.client.on('connect', () => {
        console.log('Redis Client Connected');
        this.isConnected = true;
      });

      this.client.on('ready', () => {
        console.log('Redis Client Ready');
      });

      await this.client.connect();
    } catch (error) {
      console.error('Failed to connect to Redis:', error);
      // Continue without cache if Redis is unavailable
      this.client = null;
      this.isConnected = false;
    }
  }

  async get(key: string): Promise<TitleResult | null> {
    if (!this.isConnected || !this.client) {
      return null;
    }

    try {
      const data = await this.client.get(this.makeKey(key));
      if (data) {
        const parsed = JSON.parse(data);
        // Check if cache is still valid
        if (parsed.expires > Date.now()) {
          return parsed.result;
        }
        // Remove expired entry
        await this.client.del(this.makeKey(key));
      }
    } catch (error) {
      console.error('Redis get error:', error);
    }

    return null;
  }

  async set(key: string, value: TitleResult, ttl?: number): Promise<void> {
    if (!this.isConnected || !this.client) {
      return;
    }

    try {
      const expires = Date.now() + (ttl || config.cache.ttl) * 1000;
      const data = JSON.stringify({ result: value, expires });

      await this.client.setEx(this.makeKey(key), ttl || config.cache.ttl, data);
    } catch (error) {
      console.error('Redis set error:', error);
    }
  }

  async delete(key: string): Promise<void> {
    if (!this.isConnected || !this.client) {
      return;
    }

    try {
      await this.client.del(this.makeKey(key));
    } catch (error) {
      console.error('Redis delete error:', error);
    }
  }

  async flush(): Promise<void> {
    if (!this.isConnected || !this.client) {
      return;
    }

    try {
      const keys = await this.client.keys('title:*');
      if (keys.length > 0) {
        await this.client.del(keys);
      }
    } catch (error) {
      console.error('Redis flush error:', error);
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.disconnect();
      this.client = null;
      this.isConnected = false;
    }
  }

  private makeKey(url: string): string {
    return `title:${url}`;
  }

  async getStats(): Promise<{ hits: number; misses: number; hitRate: number }> {
    if (!this.isConnected || !this.client) {
      return { hits: 0, misses: 0, hitRate: 0 };
    }

    try {
      const info = await this.client.info('stats');
      const hits = parseInt(info.match(/keyspace_hits:(\d+)/)?.[1] || '0');
      const misses = parseInt(info.match(/keyspace_misses:(\d+)/)?.[1] || '0');
      const total = hits + misses;
      const hitRate = total > 0 ? hits / total : 0;

      return { hits, misses, hitRate };
    } catch (error) {
      console.error('Redis stats error:', error);
      return { hits: 0, misses: 0, hitRate: 0 };
    }
  }
}

// Singleton instance
let cacheInstance: RedisCache | null = null;

export async function getCache(): Promise<RedisCache> {
  if (!cacheInstance) {
    cacheInstance = new RedisCache();
    await cacheInstance.connect();
  }
  return cacheInstance;
}

// In-memory fallback cache using LRU
import { LRUCache } from 'lru-cache';

class InMemoryCache {
  private cache: LRUCache<string, { result: TitleResult; expires: number }>;

  constructor(maxSize = 1000, ttl = 3600000) {
    this.cache = new LRUCache({
      max: maxSize,
      ttl: ttl,
    });
  }

  get(key: string): TitleResult | null {
    const data = this.cache.get(key);
    if (data && data.expires > Date.now()) {
      return data.result;
    }
    return null;
  }

  set(key: string, value: TitleResult, ttl = 3600): void {
    const expires = Date.now() + ttl * 1000;
    this.cache.set(key, { result: value, expires });
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  flush(): void {
    this.cache.clear();
  }

  getStats() {
    return {
      size: this.cache.size,
      capacity: this.cache.max,
    };
  }
}

// Export fallback cache
export const memoryCache = new InMemoryCache();
