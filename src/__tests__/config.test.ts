import { config, validateConfig } from '../config';

describe('Config', () => {
  describe('config object', () => {
    it('should have default values', () => {
      expect(config).toBeDefined();
      expect(config.port).toBeGreaterThan(0);
      expect(config.timeout).toBeGreaterThan(0);
      expect(config.maxConcurrentRequests).toBeGreaterThan(0);
    });

    it('should have boolean flags', () => {
      expect(typeof config.enableCaching).toBe('boolean');
      expect(typeof config.enableRateLimiting).toBe('boolean');
    });

    it('should have array properties', () => {
      expect(Array.isArray(config.allowedDomains)).toBe(true);
      expect(Array.isArray(config.blockedDomains)).toBe(true);
    });
  });

  describe('validateConfig', () => {
    it('should not throw for valid configuration', () => {
      expect(() => validateConfig()).not.toThrow();
    });

    it('should validate timeout range', () => {
      const originalTimeout = config.timeout;

      // Test invalid timeout values
      config.timeout = 500; // Too low
      expect(() => validateConfig()).toThrow(
        'Timeout must be between 1000ms and 30000ms'
      );

      config.timeout = 35000; // Too high
      expect(() => validateConfig()).toThrow(
        'Timeout must be between 1000ms and 30000ms'
      );

      // Restore original value
      config.timeout = originalTimeout;
    });

    it('should validate max concurrent requests', () => {
      const originalMax = config.maxConcurrentRequests;

      // Test invalid values
      config.maxConcurrentRequests = 0; // Too low
      expect(() => validateConfig()).toThrow(
        'Max concurrent requests must be between 1 and 50'
      );

      config.maxConcurrentRequests = 51; // Too high
      expect(() => validateConfig()).toThrow(
        'Max concurrent requests must be between 1 and 50'
      );

      // Restore original value
      config.maxConcurrentRequests = originalMax;
    });
  });
});
