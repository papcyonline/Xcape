// src/routes/users.ts
import { Router } from 'express';
import { supabase } from '../config/database';

const router = Router();

// Get user profile
router.get('/profile', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', userId)
            .single();

        if (error || !user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            success: true,
            data: user
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch profile' });
    }
});

// Update user profile
router.put('/profile', async (req, res) => {
    try {
        
        const userId = req.user!.id;
        // Remove email from the destructuring - don't update email
        const { full_name, company_name, phone, bio, timezone, avatar_url } = req.body;

        const { data: user, error } = await supabase
            .from('users')
            .update({
                full_name,
                company_name,
                phone,
                bio,
                timezone,
                avatar_url,
                updated_at: new Date().toISOString()
                // Don't include email in the update
            })
            .eq('id', userId)
            .select()
            .single();

        if (error) {
            console.error('Supabase update error:', error);
            return res.status(400).json({ error: 'Update failed', details: error.message });
        }

        if (!user) {
            return res.status(400).json({ error: 'User not found after update' });
        }

        res.json({
            success: true,
            data: user,
            message: 'Profile updated successfully'
        });
    } catch (error) {
        console.error('Profile update error:', error);
        res.status(500).json({ error: 'Failed to update profile' });
    }
});

// Get user stats
router.get('/stats', async (req, res) => {
    try {
        const userId = req.user!.id;

        // Get total leads count
        const { count: totalLeads } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId);

        // Get leads this month
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const { count: leadsThisMonth } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .gte('created_at', startOfMonth.toISOString());

        // Get conversion rate (contacted/total)
        const { count: contactedLeads } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .neq('contact_status', 'not_contacted');

        const conversionRate = totalLeads ? (contactedLeads || 0) / totalLeads * 100 : 0;

        // Get average lead score
        const { data: avgScoreData } = await supabase
            .from('leads')
            .select('lead_score')
            .eq('user_id', userId);

        const avgLeadScore = avgScoreData?.length 
            ? avgScoreData.reduce((sum, lead) => sum + lead.lead_score, 0) / avgScoreData.length 
            : 0;

        res.json({
            success: true,
            data: {
                total_leads: totalLeads || 0,
                leads_this_month: leadsThisMonth || 0,
                conversion_rate: Math.round(conversionRate * 100) / 100,
                avg_lead_score: Math.round(avgLeadScore * 100) / 100,
                quota_usage: {
                    used: req.user!.leads_used,
                    total: req.user!.leads_quota,
                    percentage: Math.round((req.user!.leads_used / req.user!.leads_quota) * 100)
                }
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});

export default router;