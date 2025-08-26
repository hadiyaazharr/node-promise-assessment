import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment';
import { SSRFProtection } from '../security/ssrf-protection';

// Rate limiting per IP
export const createRateLimiter = () => {
  return rateLimit({
    windowMs: config.security.rateLimitWindowMs,
    max: config.security.rateLimitMaxRequests,
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) => {
      // Use X-Forwarded-For if behind proxy, otherwise use IP
      return (
        req.headers['x-forwarded-for']?.toString().split(',')[0] ||
        req.socket.remoteAddress ||
        'unknown'
      );
    },
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Please try again later.',
        retryAfter: Math.ceil(config.security.rateLimitWindowMs / 1000),
      });
    },
  });
};

// API Key validation middleware
export const validateApiKey = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!config.security.apiKeyRequired) {
    return next();
  }

  const apiKey = req.headers['x-api-key'] || req.query.apiKey;

  if (!apiKey) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'API key is required',
    });
  }

  // In production, validate against stored API keys
  const validApiKeys = process.env.VALID_API_KEYS?.split(',') || [];

  if (!validApiKeys.includes(apiKey.toString())) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid API key',
    });
  }

  next();
};

// SSRF protection middleware
export const ssrfProtection = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const addresses = req.query.address;

  if (!addresses) {
    return next();
  }

  const addressList = Array.isArray(addresses) ? addresses : [addresses];

  for (const address of addressList) {
    const validation = await SSRFProtection.validateUrl(address.toString());

    if (!validation.safe) {
      return res.status(400).json({
        error: 'Bad Request',
        message: `Unsafe URL detected: ${validation.reason}`,
        url: address,
      });
    }
  }

  next();
};

// Security headers middleware
export const securityHeaders = (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains'
  );
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  next();
};

// Input validation middleware
export const validateInput = (
  req: Request,
  res: Response,
  next: NextFunction
): Response | void => {
  const addresses = req.query.address;

  if (addresses) {
    const addressList = Array.isArray(addresses) ? addresses : [addresses];

    // Check for maximum number of addresses
    if (addressList.length > 20) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Maximum 20 addresses allowed',
      });
    }

    // Validate each address format
    for (const address of addressList) {
      if (typeof address !== 'string' || address.length > 2048) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid address format',
        });
      }
    }
  }

  next();
};
