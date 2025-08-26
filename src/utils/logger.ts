interface LogLevel {
  ERROR: 0;
  WARN: 1;
  INFO: 2;
  DEBUG: 3;
}

const LOG_LEVELS: LogLevel = {
  ERROR: 0,
  WARN: 1,
  INFO: 2,
  DEBUG: 3,
};

const currentLogLevel =
  LOG_LEVELS[process.env.LOG_LEVEL as keyof LogLevel] ?? LOG_LEVELS.INFO;

interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
  data?: unknown;
  requestId?: string;
}

class Logger {
  private formatLog(
    level: string,
    message: string,
    data?: unknown,
    requestId?: string
  ): LogEntry {
    return {
      timestamp: new Date().toISOString(),
      level,
      message,
      data,
      requestId,
    };
  }

  private shouldLog(level: keyof LogLevel): boolean {
    return LOG_LEVELS[level] <= currentLogLevel;
  }

  error(message: string, data?: unknown, requestId?: string): void {
    if (this.shouldLog('ERROR')) {
      const logEntry = this.formatLog('ERROR', message, data, requestId);
      console.error(JSON.stringify(logEntry));
    }
  }

  warn(message: string, data?: unknown, requestId?: string): void {
    if (this.shouldLog('WARN')) {
      const logEntry = this.formatLog('WARN', message, data, requestId);
      console.warn(JSON.stringify(logEntry));
    }
  }

  info(message: string, data?: unknown, requestId?: string): void {
    if (this.shouldLog('INFO')) {
      const logEntry = this.formatLog('INFO', message, data, requestId);
      console.log(JSON.stringify(logEntry));
    }
  }

  debug(message: string, data?: unknown, requestId?: string): void {
    if (this.shouldLog('DEBUG')) {
      const logEntry = this.formatLog('DEBUG', message, data, requestId);
      console.log(JSON.stringify(logEntry));
    }
  }

  // Request-specific logging
  logRequest(
    method: string,
    url: string,
    statusCode: number,
    duration: number,
    requestId?: string
  ): void {
    this.info(
      'HTTP Request',
      {
        method,
        url,
        statusCode,
        duration: `${duration}ms`,
      },
      requestId
    );
  }

  logError(error: Error, context?: unknown, requestId?: string): void {
    this.error(
      'Application Error',
      {
        message: error.message,
        stack: error.stack,
        context,
      },
      requestId
    );
  }
}

export const logger = new Logger();
