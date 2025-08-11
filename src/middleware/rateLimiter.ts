import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { redisHelpers } from '../config/redis';
import { logger } from '../utils/logger';

// Rate limiter store using Redis
class RedisStore {
    private prefix: string;

    constructor(prefix = 'rate_limit:') {
        this.prefix = prefix;
    }

    async increment(key: string): Promise<{ totalHits: number; timeToExpire?: number }> {
        try {
            const redisKey = `${this.prefix}${key}`;
            const current = await redisHelpers.increment(redisKey, 1);
            
            if (current === 1) {
                // Set expiration on first hit
                await redisHelpers.set(redisKey, current, 900); // 15 minutes
            }
            
            const ttl = await redisHelpers.get(`${redisKey}_ttl`) || 900;
            
            return {
                totalHits: current,
                timeToExpire: ttl * 1000 // Convert to milliseconds
            };
        } catch (error) {
            logger.error('Redis rate limiter error:', error);
            // Fallback to allowing request if Redis fails
            return { totalHits: 1 };
        }
    }

    async decrement(key: string): Promise<void> {
        try {
            const redisKey = `${this.prefix}${key}`;
            await redisHelpers.increment(redisKey, -1);
        } catch (error) {
            logger.error('Redis rate limiter decrement error:', error);
        }
    }

    async resetKey(key: string): Promise<void> {
        try {
            const redisKey = `${this.prefix}${key}`;
            await redisHelpers.del(redisKey);
        } catch (error) {
            logger.error('Redis rate limiter reset error:', error);
        }
    }
}

// Key generator function
const keyGenerator = (req: Request): string => {
    // Use user ID if authenticated, otherwise use IP
    if (req.user?.id) {
        return `user:${req.user.id}`;
    }
    return `ip:${req.ip}`;
};

// Enhanced key generator for specific endpoints
const generateKey = (prefix: string) => (req: Request): string => {
    const baseKey = keyGenerator(req);
    return `${prefix}:${baseKey}`;
};

// Default rate limiter configuration
const defaultLimiterConfig = {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each user/IP to 100 requests per windowMs
    message: {
        error: 'Too Many Requests',
        message: 'You have exceeded the rate limit. Please try again later.',
        retryAfter: '15 minutes'
    },
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore(),
    keyGenerator,
    handler: (req: Request, res: Response) => {
        logger.warn('Rate limit exceeded', {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            path: req.path,
            userId: req.user?.id
        });

        res.status(429).json({
            error: 'Too Many Requests',
            message: 'You have exceeded the rate limit. Please try again later.',
            retryAfter: Math.ceil(15 * 60), // seconds
            timestamp: new Date().toISOString()
        });
    }
};

// General rate limiter
export const rateLimiter = rateLimit(defaultLimiterConfig);

// Strict rate limiter for authentication endpoints
export const authRateLimiter = rateLimit({
    ...defaultLimiterConfig,
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // 5 attempts per 15 minutes
    keyGenerator: generateKey('auth'),
    message: {
        error: 'Too Many Authentication Attempts',
        message: 'Too many authentication attempts. Please try again in 15 minutes.',
        retryAfter: '15 minutes'
    },
    handler: (req: Request, res: Response) => {
        logger.warn('Auth rate limit exceeded', {
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            path: req.path,
            email: req.body?.email
        });

        res.status(429).json({
            error: 'Too Many Authentication Attempts',
            message: 'Too many authentication attempts. Please try again in 15 minutes.',
            retryAfter: 15 * 60,
            timestamp: new Date().toISOString()
        });
    }
});

// Rate limiter for lead generation (more restrictive)
export const leadGenerationRateLimiter = rateLimit({
    ...defaultLimiterConfig,
    windowMs: 60 * 60 * 1000, // 1 hour
    max: (req: Request) => {
        // Different limits based on subscription plan
        const plan = req.user?.subscription_plan || 'free';
        const limits = {
            free: 5,
            starter: 20,
            pro: 50,
            enterprise: 100
        };
        return limits[plan as keyof typeof limits] || 5;
    },
    keyGenerator: generateKey('lead_generation'),
    message: {
        error: 'Lead Generation Rate Limit Exceeded',
        message: 'You have exceeded your lead generation limit. Please upgrade your plan or try again later.',
        retryAfter: '1 hour'
    },
    handler: (req: Request, res: Response) => {
        logger.warn('Lead generation rate limit exceeded', {
            ip: req.ip,
            userId: req.user?.id,
            plan: req.user?.subscription_plan,
            path: req.path
        });

        res.status(429).json({
            error: 'Lead Generation Rate Limit Exceeded',
            message: 'You have exceeded your lead generation limit for this hour.',
            retryAfter: 60 * 60,
            currentPlan: req.user?.subscription_plan || 'free',
            upgradeMessage: 'Consider upgrading your plan for higher limits.',
            timestamp: new Date().toISOString()
        });
    }
});

// Rate limiter for API calls
export const apiRateLimiter = rateLimit({
    ...defaultLimiterConfig,
    windowMs: 60 * 1000, // 1 minute
    max: (req: Request) => {
        const plan = req.user?.subscription_plan || 'free';
        const limits = {
            free: 10,
            starter: 30,
            pro: 60,
            enterprise: 120
        };
        return limits[plan as keyof typeof limits] || 10;
    },
    keyGenerator: generateKey('api'),
    skipSuccessfulRequests: false,
    skipFailedRequests: false
});

// Rate limiter for file uploads
export const uploadRateLimiter = rateLimit({
    ...defaultLimiterConfig,
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10, // 10 uploads per hour
    keyGenerator: generateKey('upload'),
    message: {
        error: 'Upload Rate Limit Exceeded',
        message: 'You have exceeded the file upload limit. Please try again later.',
        retryAfter: '1 hour'
    }
});

// Rate limiter for password reset
export const passwordResetRateLimiter = rateLimit({
    ...defaultLimiterConfig,
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3, // 3 password reset attempts per hour
    keyGenerator: generateKey('password_reset'),
    message: {
        error: 'Password Reset Rate Limit Exceeded',
        message: 'Too many password reset attempts. Please try again in 1 hour.',
        retryAfter: '1 hour'
    }
});

// Custom rate limiter for specific user actions
export const createCustomRateLimiter = (options: {
    windowMs: number;
    max: number | ((req: Request) => number);
    keyPrefix: string;
    message?: string;
}) => {
    return rateLimit({
        windowMs: options.windowMs,
        max: options.max,
        keyGenerator: generateKey(options.keyPrefix),
        store: new RedisStore(),
        message: {
            error: 'Rate Limit Exceeded',
            message: options.message || 'You have exceeded the rate limit for this action.',
            retryAfter: Math.ceil(options.windowMs / 1000)
        },
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req: Request, res: Response) => {
            logger.warn(`Rate limit exceeded for ${options.keyPrefix}`, {
                ip: req.ip,
                userId: req.user?.id,
                path: req.path
            });

            res.status(429).json({
                error: 'Rate Limit Exceeded',
                message: options.message || 'You have exceeded the rate limit for this action.',
                retryAfter: Math.ceil(options.windowMs / 1000),
                action: options.keyPrefix,
                timestamp: new Date().toISOString()
            });
        }
    });
};

// Advanced rate limiting with Redis-based sliding window
export const advancedRateLimit = async (
    req: Request,
    res: Response,
    next: Function,
    options: {
        key: string;
        windowMs: number;
        max: number;
        message?: string;
    }
): Promise<void> => {
    try {
        const { key, windowMs, max, message } = options;
        const now = Date.now();
        const windowStart = now - windowMs;

        // Use sliding window log approach
        const requestKey = `sliding_window:${key}`;
        
        // Get current request times
        const requests = await redisHelpers.get(requestKey) || [];
        
        // Filter out expired requests
        const validRequests = requests.filter((timestamp: number) => timestamp > windowStart);
        
        if (validRequests.length >= max) {
            logger.warn('Advanced rate limit exceeded', {
                key,
                requestCount: validRequests.length,
                limit: max,
                ip: req.ip,
                userId: req.user?.id
            });

            res.status(429).json({
                error: 'Rate Limit Exceeded',
                message: message || 'You have exceeded the rate limit.',
                retryAfter: Math.ceil((validRequests[0] + windowMs - now) / 1000),
                timestamp: new Date().toISOString()
            });
            return;
        }

        // Add current request and update cache
        validRequests.push(now);
        await redisHelpers.set(requestKey, validRequests, Math.ceil(windowMs / 1000));

        next();
    } catch (error) {
        logger.error('Advanced rate limiting error:', error);
        // Continue on error to avoid blocking requests
        next();
    }
};