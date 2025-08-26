import { IncomingMessage } from 'http';
import { config } from '../config';

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

export function getClientIP(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const realIP = req.headers['x-real-ip'];

  if (forwarded) {
    return Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
  }

  if (realIP) {
    return Array.isArray(realIP) ? realIP[0] : realIP;
  }

  return req.socket.remoteAddress || 'unknown';
}

export function checkRateLimit(req: IncomingMessage): {
  allowed: boolean;
  remaining: number;
  resetTime: number;
} {
  if (!config.enableRateLimiting) {
    return { allowed: true, remaining: -1, resetTime: Date.now() };
  }

  const clientIP = getClientIP(req);
  const now = Date.now();

  const entry = rateLimitStore.get(clientIP);

  if (!entry || now > entry.resetTime) {
    // First request or window expired
    const newEntry: RateLimitEntry = {
      count: 1,
      resetTime: now + config.rateLimitWindow,
    };
    rateLimitStore.set(clientIP, newEntry);

    return {
      allowed: true,
      remaining: config.rateLimitMax - 1,
      resetTime: newEntry.resetTime,
    };
  }

  if (entry.count >= config.rateLimitMax) {
    return {
      allowed: false,
      remaining: 0,
      resetTime: entry.resetTime,
    };
  }

  // Increment count
  entry.count++;
  rateLimitStore.set(clientIP, entry);

  return {
    allowed: true,
    remaining: config.rateLimitMax - entry.count,
    resetTime: entry.resetTime,
  };
}

// Clean up expired entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore.entries()) {
    if (now > entry.resetTime) {
      rateLimitStore.delete(key);
    }
  }
}, 60000); // Clean up every minute
