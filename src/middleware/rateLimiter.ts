import { Request, Response, NextFunction } from 'express';

export const rateLimiter = (req: Request, res: Response, next: NextFunction) => {
    next(); // No rate limiting for now
};

export const authRateLimiter = rateLimiter;
export const leadGenerationRateLimiter = rateLimiter;
export const apiRateLimiter = rateLimiter;
export const uploadRateLimiter = rateLimiter;
export const passwordResetRateLimiter = rateLimiter;