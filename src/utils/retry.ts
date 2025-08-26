import { config } from '../config/environment';

interface RetryOptions {
  attempts?: number;
  delay?: number;
  factor?: number;
  maxDelay?: number;
  onRetry?: (error: Error, attempt: number) => void;
}

export class RetryManager {
  private static defaultOptions: Required<RetryOptions> = {
    attempts: config.server.retryAttempts,
    delay: config.server.retryDelay,
    factor: 2,
    maxDelay: 30000,
    onRetry: () => {},
  };

  public static async execute<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> {
    const opts = { ...this.defaultOptions, ...options };
    let lastError: Error;

    for (let attempt = 1; attempt <= opts.attempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;

        if (attempt === opts.attempts) {
          throw lastError;
        }

        // Calculate delay with exponential backoff
        const delay = Math.min(
          opts.delay * Math.pow(opts.factor, attempt - 1),
          opts.maxDelay
        );

        // Add jitter to prevent thundering herd
        const jitter = Math.random() * 0.1 * delay;
        const totalDelay = delay + jitter;

        opts.onRetry(lastError, attempt);

        await this.sleep(totalDelay);
      }
    }

    throw lastError!;
  }

  private static sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  public static isRetryableError(error: Error): boolean {
    // Network errors
    if (error.message.includes('ECONNREFUSED')) return true;
    if (error.message.includes('ECONNRESET')) return true;
    if (error.message.includes('ETIMEDOUT')) return true;
    if (error.message.includes('ESOCKETTIMEDOUT')) return true;
    if (error.message.includes('ENOTFOUND')) return false; // DNS errors are not retryable

    // HTTP status codes that are retryable
    const retryableStatusCodes = [408, 429, 500, 502, 503, 504];
    if ('statusCode' in error) {
      return retryableStatusCodes.includes(
        (error as { statusCode: number }).statusCode
      );
    }

    return false;
  }
}
