import { config } from '../config';

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

export function validateUrl(url: string): ValidationResult {
  try {
    const normalizedUrl = url.startsWith('http') ? url : `https://${url}`;
    const parsedUrl = new URL(normalizedUrl);

    // Check if domain is blocked
    if (config.blockedDomains.length > 0) {
      const domain = parsedUrl.hostname;
      if (config.blockedDomains.includes(domain)) {
        return {
          isValid: false,
          error: `Domain ${domain} is blocked`,
        };
      }
    }

    // Check if domain is in allowed list (if specified)
    if (config.allowedDomains.length > 0) {
      const domain = parsedUrl.hostname;
      if (!config.allowedDomains.includes(domain)) {
        return {
          isValid: false,
          error: `Domain ${domain} is not allowed`,
        };
      }
    }

    // Basic URL validation
    if (!parsedUrl.hostname || parsedUrl.hostname.length === 0) {
      return {
        isValid: false,
        error: 'Invalid hostname',
      };
    }

    return { isValid: true };
  } catch {
    return {
      isValid: false,
      error: 'Invalid URL format',
    };
  }
}

export function validateAddresses(addresses: string[]): ValidationResult {
  if (!addresses || addresses.length === 0) {
    return {
      isValid: false,
      error: 'No addresses provided',
    };
  }

  if (addresses.length > 10) {
    return {
      isValid: false,
      error: 'Maximum 10 addresses allowed per request',
    };
  }

  for (const address of addresses) {
    const validation = validateUrl(address);
    if (!validation.isValid) {
      return validation;
    }
  }

  return { isValid: true };
}

export function sanitizeInput(input: string): string {
  return input
    .trim()
    .replace(/[<>]/g, '') // Remove potential HTML tags
    .substring(0, 1000); // Limit length
}
