import { Router } from 'express';
import { supabase } from '../config/database';

const router = Router();

// Subscription plans configuration
const PLANS = {
    free: {
        name: 'Free',
        price: 0,
        leads_quota: 100,
        api_calls_quota: 1000,
        export_quota: 5,
        features: ['Basic lead generation', 'Email export', 'Basic analytics']
    },
    basic: {
        name: 'Basic',
        price: 29,
        leads_quota: 1000,
        api_calls_quota: 10000,
        export_quota: 50,
        features: ['Advanced lead generation', 'Email campaigns', 'All export formats', 'Tags & filters']
    },
    premium: {
        name: 'Premium',
        price: 99,
        leads_quota: 5000,
        api_calls_quota: 50000,
        export_quota: 200,
        features: ['Everything in Basic', 'AI enrichment', 'Advanced analytics', 'API access', 'Priority support']
    },
    enterprise: {
        name: 'Enterprise',
        price: 299,
        leads_quota: 20000,
        api_calls_quota: 200000,
        export_quota: 1000,
        features: ['Everything in Premium', 'Custom integrations', 'Dedicated support', 'White-label options']
    }
};

// Get all available plans
router.get('/plans', (req, res) => {
    res.json({
        success: true,
        data: Object.entries(PLANS).map(([key, plan]) => ({
            id: key,
            ...plan
        }))
    });
});

// Get current subscription
router.get('/current', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: subscription, error } = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .single();

        if (error) {
            throw error;
        }

        const currentPlan = PLANS[subscription.plan_name as keyof typeof PLANS];

        res.json({
            success: true,
            data: {
                ...subscription,
                plan_details: currentPlan,
                usage: {
                    leads_used: req.user!.leads_used,
                    leads_remaining: subscription.leads_quota - req.user!.leads_used,
                    leads_percentage: Math.round((req.user!.leads_used / subscription.leads_quota) * 100)
                }
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch subscription' });
    }
});

// Upgrade/downgrade subscription
router.post('/change-plan', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { plan_name } = req.body;

        if (!PLANS[plan_name as keyof typeof PLANS]) {
            return res.status(400).json({ error: 'Invalid plan' });
        }

        const newPlan = PLANS[plan_name as keyof typeof PLANS];

        // Update subscription
        const { data: subscription, error: subError } = await supabase
            .from('subscriptions')
            .update({
                plan_name,
                leads_quota: newPlan.leads_quota,
                api_calls_quota: newPlan.api_calls_quota,
                export_quota: newPlan.export_quota,
                status: 'active',
                current_period_start: new Date().toISOString(),
                current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            })
            .eq('user_id', userId)
            .select()
            .single();

        if (subError) {
            throw subError;
        }

        // Update user
        await supabase
            .from('users')
            .update({
                subscription_plan: plan_name,
                leads_quota: newPlan.leads_quota
            })
            .eq('id', userId);

        res.json({
            success: true,
            data: subscription,
            message: `Successfully upgraded to ${newPlan.name} plan`
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to change plan' });
    }
});

// Get usage statistics
router.get('/usage', async (req, res) => {
    try {
        const userId = req.user!.id;

        // Get current period usage
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const { count: leadsThisMonth } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .gte('created_at', startOfMonth.toISOString());

        const { count: exportsThisMonth } = await supabase
            .from('export_history') // This would be a real table
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .gte('created_at', startOfMonth.toISOString()) || { count: 0 };

        const subscription = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .single();

        const usage = {
            leads: {
                used: req.user!.leads_used,
                quota: subscription.data?.leads_quota || 100,
                this_month: leadsThisMonth || 0
            },
            exports: {
                used: exportsThisMonth || 0,
                quota: subscription.data?.export_quota || 5
            },
            api_calls: {
                used: 0, // Would track from actual usage
                quota: subscription.data?.api_calls_quota || 1000
            }
        };

        res.json({
            success: true,
            data: usage
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch usage' });
    }
});

export default router;