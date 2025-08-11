import { Router } from 'express';
import { supabase } from '../config/database';

const router = Router();

// Use service role client for admin operations
const { createClient } = require('@supabase/supabase-js');
const adminSupabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Register - Simple registration, profile created on first login
router.post('/register', async (req, res) => {
    try {
        const { email, password, full_name, company_name } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }

        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { full_name, company_name }
            }
        });

        if (error) {
            return res.status(400).json({ error: error.message });
        }

        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            data: {
                user: data.user,
                session: data.session
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Registration failed' });
    }
});

// Login - FIXED to get profile from users table
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            return res.status(401).json({ error: error.message });
        }

        // Get user profile from users table
        const { data: profile, error: profileError } = await adminSupabase
            .from('users')
            .select('*')
            .eq('id', data.user.id)
            .single();

        if (profileError) {
            // Create profile if missing
            const { data: newProfile, error: createError } = await adminSupabase
                .from('users')
                .insert({
                    id: data.user.id,
                    email: data.user.email,
                    full_name: data.user.user_metadata?.full_name || '',
                    company_name: data.user.user_metadata?.company_name || null,
                    subscription_plan: 'free',
                    leads_quota: 100,
                    leads_used: 0
                })
                .select()
                .single();

            if (createError) {
                return res.status(500).json({ error: 'Failed to create user profile' });
            }

            res.json({
                token: data.session?.access_token,
                user: newProfile
            });
        } else {
            res.json({
                token: data.session?.access_token,
                user: profile
            });
        }
    } catch (error) {
        res.status(500).json({ error: 'Login failed' });
    }
});

// Logout
router.post('/logout', async (req, res) => {
    try {
        const { error } = await supabase.auth.signOut();
        
        if (error) {
            return res.status(400).json({ error: error.message });
        }

        res.json({
            success: true,
            message: 'Logged out successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Logout failed' });
    }
});

// Forgot Password
router.post('/forgot-password', async (req, res) => {
    try {
        const { email } = req.body;
        
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: 'http://localhost:3000/reset-password',
        });

        if (error) {
            return res.status(400).json({ error: error.message });
        }

        res.json({
            success: true,
            message: 'Password reset email sent successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to send reset email' });
    }
});

// Reset Password
router.post('/reset-password', async (req, res) => {
    try {
        const { password, access_token, refresh_token } = req.body;
        
        if (!password || !access_token) {
            return res.status(400).json({ error: 'Password and access token are required' });
        }

        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
            access_token,
            refresh_token
        });

        if (sessionError) {
            return res.status(400).json({ error: sessionError.message });
        }

        const { data, error } = await supabase.auth.updateUser({
            password: password
        });

        if (error) {
            return res.status(400).json({ error: error.message });
        }

        res.json({
            success: true,
            message: 'Password updated successfully',
            user: data.user
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to reset password' });
    }
});

export default router;