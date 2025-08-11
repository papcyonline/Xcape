import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

// Custom error class
export class AppError extends Error {
    statusCode: number;
    isOperational: boolean;
    code?: string;

    constructor(message: string, statusCode: number = 500, code?: string) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = true;
        this.code = code;

        Error.captureStackTrace(this, this.constructor);
    }
}

// Specific error types
export class ValidationError extends AppError {
    constructor(message: string, details?: any) {
        super(message, 400, 'VALIDATION_ERROR');
        this.name = 'ValidationError';
    }
}

export class NotFoundError extends AppError {
    constructor(resource: string = 'Resource') {
        super(`${resource} not found`, 404, 'NOT_FOUND');
        this.name = 'NotFoundError';
    }
}

export class UnauthorizedError extends AppError {
    constructor(message: string = 'Unauthorized access') {
        super(message, 401, 'UNAUTHORIZED');
        this.name = 'UnauthorizedError';
    }
}

export class ForbiddenError extends AppError {
    constructor(message: string = 'Forbidden') {
        super(message, 403, 'FORBIDDEN');
        this.name = 'ForbiddenError';
    }
}

export class ConflictError extends AppError {
    constructor(message: string = 'Resource conflict') {
        super(message, 409, 'CONFLICT');
        this.name = 'ConflictError';
    }
}

export class RateLimitError extends AppError {
    constructor(message: string = 'Rate limit exceeded') {
        super(message, 429, 'RATE_LIMIT_EXCEEDED');
        this.name = 'RateLimitError';
    }
}

export class QuotaExceededError extends AppError {
    constructor(message: string = 'Quota exceeded') {
        super(message, 402, 'QUOTA_EXCEEDED');
        this.name = 'QuotaExceededError';
    }
}

export class ExternalAPIError extends AppError {
    constructor(service: string, message: string = 'External API error') {
        super(`${service}: ${message}`, 503, 'EXTERNAL_API_ERROR');
        this.name = 'ExternalAPIError';
    }
}

// Error response interface
interface ErrorResponse {
    error: string;
    message: string;
    code?: string;
    statusCode: number;
    timestamp: string;
    path: string;
    requestId?: string;
    details?: any;
    stack?: string;
}

// Handle different types of errors
const handleCastError = (error: any): AppError => {
    const message = `Invalid ${error.path}: ${error.value}`;
    return new ValidationError(message);
};

const handleDuplicateFieldsDB = (error: any): AppError => {
    const value = error.detail.match(/(["'])(\\?.)*?\1/)?.[0];
    const message = `Duplicate field value: ${value}. Please use another value!`;
    return new ConflictError(message);
};

const handleValidationErrorDB = (error: any): AppError => {
    const errors = Object.values(error.errors).map((val: any) => val.message);
    const message = `Invalid input data. ${errors.join('. ')}`;
    return new ValidationError(message);
};

const handleJWTError = (): AppError => {
    return new UnauthorizedError('Invalid token. Please log in again!');
};

const handleJWTExpiredError = (): AppError => {
    return new UnauthorizedError('Your token has expired! Please log in again.');
};

const handleSupabaseError = (error: any): AppError => {
    // Handle different Supabase error codes
    switch (error.code) {
        case 'PGRST116':
            return new NotFoundError('Resource not found');
        case 'PGRST301':
            return new ForbiddenError('Insufficient permissions');
        case '23505':
            return new ConflictError('Resource already exists');
        case '23503':
            return new ValidationError('Referenced resource does not exist');
        case '42703':
            return new ValidationError('Invalid field specified');
        default:
            return new AppError(error.message || 'Database error', 500, 'DATABASE_ERROR');
    }
};

// Send error response in development
const sendErrorDev = (err: AppError, req: Request, res: Response): void => {
    const errorResponse: ErrorResponse = {
        error: err.name || 'Error',
        message: err.message,
        code: err.code,
        statusCode: err.statusCode,
        timestamp: new Date().toISOString(),
        path: req.originalUrl,
        requestId: req.id,
        stack: err.stack
    };

    res.status(err.statusCode).json(errorResponse);
};

// Send error response in production
const sendErrorProd = (err: AppError, req: Request, res: Response): void => {
    // Operational, trusted error: send message to client
    if (err.isOperational) {
        const errorResponse: ErrorResponse = {
            error: err.name || 'Error',
            message: err.message,
            code: err.code,
            statusCode: err.statusCode,
            timestamp: new Date().toISOString(),
            path: req.originalUrl,
            requestId: req.id
        };

        res.status(err.statusCode).json(errorResponse);
    } else {
        // Programming or other unknown error: don't leak error details
        logger.error('UNKNOWN ERROR:', err);

        const errorResponse: ErrorResponse = {
            error: 'Internal Server Error',
            message: 'Something went wrong!',
            statusCode: 500,
            timestamp: new Date().toISOString(),
            path: req.originalUrl,
            requestId: req.id
        };

        res.status(500).json(errorResponse);
    }
};

// Main error handling middleware
export const errorHandler = (
    err: any,
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    // Set default error values
    err.statusCode = err.statusCode || 500;
    err.status = err.status || 'error';

    // Log error
    logger.error('Error occurred:', {
        message: err.message,
        statusCode: err.statusCode,
        path: req.originalUrl,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        requestId: req.id,
        userId: req.user?.id,
        stack: err.stack
    });

    let error = { ...err };
    error.message = err.message;

    // Handle specific error types
    if (err.name === 'CastError') error = handleCastError(error);
    if (err.code === 11000) error = handleDuplicateFieldsDB(error);
    if (err.name === 'ValidationError') error = handleValidationErrorDB(error);
    if (err.name === 'JsonWebTokenError') error = handleJWTError();
    if (err.name === 'TokenExpiredError') error = handleJWTExpiredError();
    if (err.code && typeof err.code === 'string') error = handleSupabaseError(error);

    // Send error response
    if (process.env.NODE_ENV === 'development') {
        sendErrorDev(error, req, res);
    } else {
        sendErrorProd(error, req, res);
    }
};

// Async error wrapper
export const catchAsync = (fn: Function) => {
    return (req: Request, res: Response, next: NextFunction) => {
        fn(req, res, next).catch(next);
    };
};

// 404 handler for unmatched routes
export const notFoundHandler = (req: Request, res: Response, next: NextFunction): void => {
    const error = new NotFoundError(`Route ${req.originalUrl} not found`);
    next(error);
};

// Validation error handler
export const handleValidationError = (errors: any[]): ValidationError => {
    const message = errors.map(error => error.msg).join('. ');
    return new ValidationError(`Validation failed: ${message}`);
};

// Database connection error handler
export const handleDatabaseError = (error: any): AppError => {
    if (error.code === 'ECONNREFUSED') {
        return new AppError('Database connection failed', 503, 'DATABASE_CONNECTION_ERROR');
    }
    
    if (error.code === 'ENOTFOUND') {
        return new AppError('Database host not found', 503, 'DATABASE_HOST_ERROR');
    }

    return new AppError('Database error occurred', 500, 'DATABASE_ERROR');
};

// External API error handler
export const handleExternalAPIError = (service: string, error: any): ExternalAPIError => {
    let message = 'External API error';
    
    if (error.response?.status === 401) {
        message = 'API authentication failed';
    } else if (error.response?.status === 403) {
        message = 'API access forbidden';
    } else if (error.response?.status === 429) {
        message = 'API rate limit exceeded';
    } else if (error.response?.status >= 500) {
        message = 'API service unavailable';
    } else if (error.code === 'ECONNABORTED') {
        message = 'API request timeout';
    } else if (error.code === 'ENOTFOUND') {
        message = 'API service not found';
    }

    return new ExternalAPIError(service, message);
};