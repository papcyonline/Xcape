// src/middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { supabase } from '../config/database';

declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
                email: string;
                subscription_plan: string;
                leads_quota: number;
                leads_used: number;
            };
        }
    }
}

export const authenticateUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.substring(7);
        
        // Verify with Supabase
        const { data: { user }, error } = await supabase.auth.getUser(token);
        
        if (error || !user) {
            return res.status(401).json({ error: 'Invalid token' });
        }

        // Get user profile
        const { data: profile, error: profileError } = await supabase
            .from('users')
            .select('*')
            .eq('id', user.id)
            .single();

        if (profileError || !profile) {
            return res.status(401).json({ error: 'User profile not found' });
        }

        req.user = {
            id: profile.id,
            email: profile.email,
            subscription_plan: profile.subscription_plan,
            leads_quota: profile.leads_quota,
            leads_used: profile.leads_used
        };

        next();
    } catch (error) {
        return res.status(500).json({ error: 'Authentication failed' });
    }
};