import { createClient, RedisClientType } from 'redis';
import { logger } from '../utils/logger';

// Redis configuration
const redisConfig = {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    password: process.env.REDIS_PASSWORD,
    database: parseInt(process.env.REDIS_DB || '0'),
    retryDelayOnFailover: 100,
    enableReadyCheck: false,
    maxRetriesPerRequest: 3,
};

// Create Redis client
export const redis: RedisClientType = createClient(redisConfig);

// Redis connection handlers
redis.on('connect', () => {
    logger.info('🔗 Connecting to Redis...');
});

redis.on('ready', () => {
    logger.info('✅ Redis connection ready');
});

redis.on('error', (error) => {
    logger.error('❌ Redis connection error:', error);
});

redis.on('end', () => {
    logger.info('🔌 Redis connection ended');
});

// Initialize Redis connection
export const initializeRedis = async (): Promise<void> => {
    try {
        if (!redis.isOpen) {
            await redis.connect();
        }
        
        // Test the connection
        await redis.ping();
        logger.info('✅ Redis initialized successfully');
    } catch (error) {
        logger.error('❌ Redis initialization failed:', error);
        // Don't throw error - Redis is optional for basic functionality
        logger.warn('⚠️ Continuing without Redis (caching disabled)');
    }
};

// Redis helper functions
export const redisHelpers = {
    // Cache with TTL
    async set(key: string, value: any, ttlSeconds: number = 3600): Promise<boolean> {
        try {
            if (!redis.isOpen) {
                logger.warn('Redis not connected, skipping cache set');
                return false;
            }

            const serializedValue = JSON.stringify(value);
            await redis.setEx(key, ttlSeconds, serializedValue);
            return true;
        } catch (error) {
            logger.error(`Error setting cache key ${key}:`, error);
            return false;
        }
    },

    // Get from cache
    async get<T>(key: string): Promise<T | null> {
        try {
            if (!redis.isOpen) {
                return null;
            }

            const value = await redis.get(key);
            if (!value) {
                return null;
            }

            return JSON.parse(value) as T;
        } catch (error) {
            logger.error(`Error getting cache key ${key}:`, error);
            return null;
        }
    },

    // Delete from cache
    async del(key: string): Promise<boolean> {
        try {
            if (!redis.isOpen) {
                return false;
            }

            const result = await redis.del(key);
            return result > 0;
        } catch (error) {
            logger.error(`Error deleting cache key ${key}:`, error);
            return false;
        }
    },

    // Check if key exists
    async exists(key: string): Promise<boolean> {
        try {
            if (!redis.isOpen) {
                return false;
            }

            const result = await redis.exists(key);
            return result === 1;
        } catch (error) {
            logger.error(`Error checking cache key ${key}:`, error);
            return false;
        }
    },

    // Set with expiration time
    async setWithExpiry(key: string, value: any, expirationDate: Date): Promise<boolean> {
        try {
            if (!redis.isOpen) {
                return false;
            }

            const ttl = Math.floor((expirationDate.getTime() - Date.now()) / 1000);
            if (ttl <= 0) {
                return false;
            }

            return await this.set(key, value, ttl);
        } catch (error) {
            logger.error(`Error setting cache with expiry ${key}:`, error);
            return false;
        }
    },

    // Increment counter
    async increment(key: string, amount: number = 1): Promise<number> {
        try {
            if (!redis.isOpen) {
                return 0;
            }

            return await redis.incrBy(key, amount);
        } catch (error) {
            logger.error(`Error incrementing ${key}:`, error);
            return 0;
        }
    },

    // Rate limiting helper
    async rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
        try {
            if (!redis.isOpen) {
                return { allowed: true, remaining: limit - 1, resetTime: Date.now() + windowSeconds * 1000 };
            }

            const current = await redis.incr(key);
            
            if (current === 1) {
                await redis.expire(key, windowSeconds);
            }

            const ttl = await redis.ttl(key);
            const resetTime = Date.now() + ttl * 1000;

            return {
                allowed: current <= limit,
                remaining: Math.max(0, limit - current),
                resetTime
            };
        } catch (error) {
            logger.error(`Error in rate limiting for ${key}:`, error);
            return { allowed: true, remaining: limit - 1, resetTime: Date.now() + windowSeconds * 1000 };
        }
    },

    // Store lead generation job status
    async setJobStatus(jobId: string, status: 'pending' | 'processing' | 'completed' | 'failed', data?: any): Promise<boolean> {
        const jobData = {
            status,
            data,
            updatedAt: new Date().toISOString()
        };

        return await this.set(`job:${jobId}`, jobData, 3600); // 1 hour TTL
    },

    // Get lead generation job status
    async getJobStatus(jobId: string): Promise<any> {
        return await this.get(`job:${jobId}`);
    },

    // Cache user data
    async cacheUser(userId: string, userData: any, ttlSeconds: number = 900): Promise<boolean> {
        return await this.set(`user:${userId}`, userData, ttlSeconds);
    },

    // Get cached user data
    async getCachedUser(userId: string): Promise<any> {
        return await this.get(`user:${userId}`);
    },

    // Cache API response
    async cacheApiResponse(endpoint: string, params: any, response: any, ttlSeconds: number = 300): Promise<boolean> {
        const cacheKey = `api:${endpoint}:${JSON.stringify(params)}`;
        return await this.set(cacheKey, response, ttlSeconds);
    },

    // Get cached API response
    async getCachedApiResponse(endpoint: string, params: any): Promise<any> {
        const cacheKey = `api:${endpoint}:${JSON.stringify(params)}`;
        return await this.get(cacheKey);
    }
};

// Graceful shutdown
export const closeRedis = async (): Promise<void> => {
    try {
        if (redis.isOpen) {
            await redis.quit();
            logger.info('✅ Redis connection closed gracefully');
        }
    } catch (error) {
        logger.error('❌ Error closing Redis connection:', error);
    }
};