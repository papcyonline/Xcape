import { createLogger, format, transports, Logger } from 'winston';
import path from 'path';

// Define log levels
const levels = {
    error: 0,
    warn: 1,
    info: 2,
    http: 3,
    debug: 4
};

// Define colors for each level
const colors = {
    error: 'red',
    warn: 'yellow',
    info: 'green',
    http: 'magenta',
    debug: 'white'
};

// Tell winston that you want to link the colors
const { colorize, combine, timestamp, errors, json, printf, simple } = format;

// Custom format for console output
const consoleFormat = printf(({ level, message, timestamp, stack, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    
    // Add stack trace for errors
    if (stack) {
        log += `\n${stack}`;
    }
    
    // Add metadata if present
    if (Object.keys(meta).length > 0) {
        log += `\n${JSON.stringify(meta, null, 2)}`;
    }
    
    return log;
});

// Custom format for file output
const fileFormat = combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    json()
);

// Console format with colors
const consoleFormatWithColors = combine(
    colorize({ all: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    consoleFormat
);

// Determine log level based on environment
const level = (): string => {
    const env = process.env.NODE_ENV || 'development';
    const isDevelopment = env === 'development';
    return isDevelopment ? 'debug' : 'warn';
};

// Create the logger
export const logger: Logger = createLogger({
    level: level(),
    levels,
    format: fileFormat,
    defaultMeta: {
        service: 'lead-generation-api',
        environment: process.env.NODE_ENV || 'development'
    },
    transports: [
        // Console transport
        new transports.Console({
            format: process.env.NODE_ENV === 'production' 
                ? fileFormat 
                : consoleFormatWithColors
        }),
        
        // File transport for errors
        new transports.File({
            filename: path.join('logs', 'error.log'),
            level: 'error',
            maxsize: 5242880, // 5MB
            maxFiles: 5,
            format: fileFormat
        }),
        
        // File transport for all logs
        new transports.File({
            filename: path.join('logs', 'combined.log'),
            maxsize: 5242880, // 5MB
            maxFiles: 5,
            format: fileFormat
        })
    ],
    
    // Handle exceptions and rejections
    exceptionHandlers: [
        new transports.File({
            filename: path.join('logs', 'exceptions.log'),
            format: fileFormat
        })
    ],
    
    rejectionHandlers: [
        new transports.File({
            filename: path.join('logs', 'rejections.log'),
            format: fileFormat
        })
    ],
    
    // Exit on handled exceptions
    exitOnError: false
});

// Create logs directory if it doesn't exist
import fs from 'fs';
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

// Stream for Morgan middleware
export const loggerStream = {
    write: (message: string) => {
        logger.http(message.trim());
    }
};

// Enhanced logging methods
export const loggerHelpers = {
    // Log API requests
    logRequest: (req: any, startTime: number) => {
        const duration = Date.now() - startTime;
        logger.http('API Request', {
            method: req.method,
            url: req.originalUrl,
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            userId: req.user?.id,
            duration: `${duration}ms`,
            requestId: req.id
        });
    },

    // Log API responses
    logResponse: (req: any, res: any, startTime: number) => {
        const duration = Date.now() - startTime;
        logger.http('API Response', {
            method: req.method,
            url: req.originalUrl,
            statusCode: res.statusCode,
            duration: `${duration}ms`,
            userId: req.user?.id,
            requestId: req.id
        });
    },

    // Log database operations
    logDatabase: (operation: string, table: string, duration?: number, error?: any) => {
        if (error) {
            logger.error('Database Error', {
                operation,
                table,
                duration: duration ? `${duration}ms` : undefined,
                error: error.message,
                stack: error.stack
            });
        } else {
            logger.debug('Database Operation', {
                operation,
                table,
                duration: duration ? `${duration}ms` : undefined
            });
        }
    },

    // Log external API calls
    logExternalAPI: (service: string, endpoint: string, method: string, statusCode?: number, duration?: number, error?: any) => {
        if (error) {
            logger.error('External API Error', {
                service,
                endpoint,
                method,
                duration: duration ? `${duration}ms` : undefined,
                error: error.message
            });
        } else {
            logger.info('External API Call', {
                service,
                endpoint,
                method,
                statusCode,
                duration: duration ? `${duration}ms` : undefined
            });
        }
    },

    // Log user actions
    logUserAction: (userId: string, action: string, resource?: string, metadata?: any) => {
        logger.info('User Action', {
            userId,
            action,
            resource,
            metadata,
            timestamp: new Date().toISOString()
        });
    },

    // Log security events
    logSecurityEvent: (event: string, details: any, severity: 'low' | 'medium' | 'high' | 'critical' = 'medium') => {
        logger.warn('Security Event', {
            event,
            severity,
            details,
            timestamp: new Date().toISOString()
        });
    },

    // Log performance metrics
    logPerformance: (metric: string, value: number, unit: string, metadata?: any) => {
        logger.info('Performance Metric', {
            metric,
            value,
            unit,
            metadata,
            timestamp: new Date().toISOString()
        });
    },

    // Log business metrics
    logBusinessMetric: (metric: string, value: number, userId?: string, metadata?: any) => {
        logger.info('Business Metric', {
            metric,
            value,
            userId,
            metadata,
            timestamp: new Date().toISOString()
        });
    },

    // Log error with context
    logError: (error: Error, context?: any) => {
        logger.error('Application Error', {
            message: error.message,
            stack: error.stack,
            context,
            timestamp: new Date().toISOString()
        });
    },

    // Log with structured data
    logStructured: (level: 'error' | 'warn' | 'info' | 'debug', message: string, data: any) => {
        logger.log(level, message, {
            ...data,
            timestamp: new Date().toISOString()
        });
    }
};

// Performance monitoring
export const performanceLogger = {
    // Track function execution time
    trackExecution: <T>(fn: () => Promise<T>, name: string): Promise<T> => {
        const startTime = Date.now();
        return fn().then(
            (result) => {
                const duration = Date.now() - startTime;
                loggerHelpers.logPerformance(`function_execution`, duration, 'ms', { functionName: name });
                return result;
            },
            (error) => {
                const duration = Date.now() - startTime;
                loggerHelpers.logPerformance(`function_execution_error`, duration, 'ms', { 
                    functionName: name,
                    error: error.message 
                });
                throw error;
            }
        );
    },

    // Create a timer
    createTimer: (name: string) => {
        const startTime = Date.now();
        return {
            end: (metadata?: any) => {
                const duration = Date.now() - startTime;
                loggerHelpers.logPerformance(name, duration, 'ms', metadata);
                return duration;
            }
        };
    }
};

// Express middleware for request logging
export const requestLogger = (req: any, res: any, next: any) => {
    const startTime = Date.now();
    
    // Log incoming request
    loggerHelpers.logRequest(req, startTime);
    
    // Override res.end to log response
    const originalEnd = res.end;
    res.end = function(...args: any[]) {
        loggerHelpers.logResponse(req, res, startTime);
        originalEnd.apply(this, args);
    };
    
    next();
};

// Error logging middleware
export const errorLogger = (error: any, req: any, res: any, next: any) => {
    loggerHelpers.logError(error, {
        method: req.method,
        url: req.originalUrl,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        userId: req.user?.id,
        requestId: req.id,
        body: req.body,
        params: req.params,
        query: req.query
    });
    
    next(error);
};

// Add colors to winston
import winston from 'winston';
winston.addColors(colors);

// Export default logger
export default logger;