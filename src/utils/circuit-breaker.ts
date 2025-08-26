import { config } from '../config/environment';

enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

interface CircuitBreakerOptions {
  errorThreshold?: number;
  timeout?: number;
  buckets?: number;
  volumeThreshold?: number;
}

export class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failures: number[] = [];
  private successes: number[] = [];
  private nextAttempt: number = Date.now();
  private readonly options: Required<CircuitBreakerOptions>;

  constructor(options: CircuitBreakerOptions = {}) {
    this.options = {
      errorThreshold:
        options.errorThreshold || config.circuitBreaker.errorThreshold,
      timeout: options.timeout || config.circuitBreaker.timeout,
      buckets: options.buckets || config.circuitBreaker.buckets,
      volumeThreshold: options.volumeThreshold || 10,
    };
  }

  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.OPEN) {
      if (Date.now() < this.nextAttempt) {
        throw new Error('Circuit breaker is OPEN');
      }
      this.state = CircuitState.HALF_OPEN;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failures = [];
    this.successes.push(Date.now());
    this.cleanOldMetrics();

    if (this.state === CircuitState.HALF_OPEN) {
      this.state = CircuitState.CLOSED;
    }
  }

  private onFailure(): void {
    this.failures.push(Date.now());
    this.cleanOldMetrics();

    if (this.state === CircuitState.HALF_OPEN) {
      this.state = CircuitState.OPEN;
      this.nextAttempt = Date.now() + this.options.timeout;
      return;
    }

    if (this.shouldOpen()) {
      this.state = CircuitState.OPEN;
      this.nextAttempt = Date.now() + this.options.timeout;
    }
  }

  private shouldOpen(): boolean {
    const total = this.failures.length + this.successes.length;

    if (total < this.options.volumeThreshold) {
      return false;
    }

    const errorRate = this.failures.length / total;
    return errorRate >= this.options.errorThreshold;
  }

  private cleanOldMetrics(): void {
    const now = Date.now();
    const windowSize = this.options.timeout / this.options.buckets;
    const cutoff = now - windowSize;

    this.failures = this.failures.filter((timestamp) => timestamp > cutoff);
    this.successes = this.successes.filter((timestamp) => timestamp > cutoff);
  }

  public getState(): CircuitState {
    return this.state;
  }

  public getMetrics(): {
    state: CircuitState;
    failures: number;
    successes: number;
    errorRate: number;
  } {
    const total = this.failures.length + this.successes.length;
    const errorRate = total > 0 ? this.failures.length / total : 0;

    return {
      state: this.state,
      failures: this.failures.length,
      successes: this.successes.length,
      errorRate,
    };
  }

  public reset(): void {
    this.state = CircuitState.CLOSED;
    this.failures = [];
    this.successes = [];
    this.nextAttempt = Date.now();
  }
}

// Circuit breaker manager for different domains
export class CircuitBreakerManager {
  private static breakers = new Map<string, CircuitBreaker>();

  public static getBreaker(domain: string): CircuitBreaker {
    if (!this.breakers.has(domain)) {
      this.breakers.set(domain, new CircuitBreaker());
    }
    return this.breakers.get(domain)!;
  }

  public static getAllMetrics(): Map<
    string,
    ReturnType<CircuitBreaker['getMetrics']>
  > {
    const metrics = new Map();
    this.breakers.forEach((breaker, domain) => {
      metrics.set(domain, breaker.getMetrics());
    });
    return metrics;
  }

  public static resetAll(): void {
    this.breakers.forEach((breaker) => breaker.reset());
  }
}
