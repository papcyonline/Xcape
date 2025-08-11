import { Router } from 'express';
import { supabase } from '../config/database';

const router = Router();

// Dashboard overview
router.get('/overview', async (req, res) => {
    try {
        const userId = req.user!.id;
        
        // Get total leads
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

        // Get leads this week
        const startOfWeek = new Date();
        startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
        startOfWeek.setHours(0, 0, 0, 0);

        const { count: leadsThisWeek } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .gte('created_at', startOfWeek.toISOString());

        // Get conversion metrics
        const { count: contactedLeads } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .neq('contact_status', 'not_contacted');

        const { count: convertedLeads } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .eq('contact_status', 'converted');

        // Get average lead score
        const { data: scoreData } = await supabase
            .from('leads')
            .select('lead_score')
            .eq('user_id', userId);

        const avgLeadScore = scoreData?.length 
            ? scoreData.reduce((sum, lead) => sum + lead.lead_score, 0) / scoreData.length 
            : 0;

        const conversionRate = totalLeads ? (convertedLeads || 0) / totalLeads * 100 : 0;
        const contactRate = totalLeads ? (contactedLeads || 0) / totalLeads * 100 : 0;

        res.json({
            success: true,
            data: {
                total_leads: totalLeads || 0,
                leads_this_month: leadsThisMonth || 0,
                leads_this_week: leadsThisWeek || 0,
                conversion_rate: Math.round(conversionRate * 100) / 100,
                contact_rate: Math.round(contactRate * 100) / 100,
                avg_lead_score: Math.round(avgLeadScore * 100) / 100,
                quota_usage: {
                    used: req.user!.leads_used,
                    total: req.user!.leads_quota,
                    percentage: Math.round((req.user!.leads_used / req.user!.leads_quota) * 100)
                }
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch overview' });
    }
});

// Lead status distribution
router.get('/status-distribution', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: statusData } = await supabase
            .from('leads')
            .select('contact_status')
            .eq('user_id', userId);

        const distribution = {
            not_contacted: 0,
            contacted: 0,
            responded: 0,
            qualified: 0,
            converted: 0,
            unqualified: 0
        };

        statusData?.forEach(lead => {
            if (distribution.hasOwnProperty(lead.contact_status)) {
                distribution[lead.contact_status as keyof typeof distribution]++;
            }
        });

        res.json({
            success: true,
            data: distribution
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch status distribution' });
    }
});

// Source breakdown
router.get('/source-breakdown', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: sourceData } = await supabase
            .from('leads')
            .select('source')
            .eq('user_id', userId);

        const sources: { [key: string]: number } = {};
        const total = sourceData?.length || 0;

        sourceData?.forEach(lead => {
            sources[lead.source] = (sources[lead.source] || 0) + 1;
        });

        const breakdown = Object.entries(sources).map(([source, count]) => ({
            source,
            count,
            percentage: total ? Math.round((count / total) * 10000) / 100 : 0
        }));

        res.json({
            success: true,
            data: breakdown
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch source breakdown' });
    }
});

// Industry breakdown
router.get('/industry-breakdown', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: industryData } = await supabase
            .from('leads')
            .select('industry, lead_score')
            .eq('user_id', userId)
            .not('industry', 'is', null);

        const industries: { [key: string]: { count: number; totalScore: number } } = {};
        const total = industryData?.length || 0;

        industryData?.forEach(lead => {
            if (!industries[lead.industry]) {
                industries[lead.industry] = { count: 0, totalScore: 0 };
            }
            industries[lead.industry].count++;
            industries[lead.industry].totalScore += lead.lead_score || 0;
        });

        const breakdown = Object.entries(industries).map(([industry, data]) => ({
            industry,
            count: data.count,
            percentage: total ? Math.round((data.count / total) * 10000) / 100 : 0,
            avg_score: Math.round((data.totalScore / data.count) * 100) / 100
        }));

        res.json({
            success: true,
            data: breakdown.sort((a, b) => b.count - a.count)
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch industry breakdown' });
    }
});

// Daily lead generation stats (last 30 days)
router.get('/daily-stats', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { days = 30 } = req.query;

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - Number(days));

        const { data: dailyData } = await supabase
            .from('leads')
            .select('created_at, lead_score, source')
            .eq('user_id', userId)
            .gte('created_at', startDate.toISOString())
            .order('created_at', { ascending: true });

        // Group by date
        const dailyStats: { [key: string]: { count: number; totalScore: number; sources: Set<string> } } = {};

        dailyData?.forEach(lead => {
            const date = new Date(lead.created_at).toISOString().split('T')[0];
            if (!dailyStats[date]) {
                dailyStats[date] = { count: 0, totalScore: 0, sources: new Set() };
            }
            dailyStats[date].count++;
            dailyStats[date].totalScore += lead.lead_score || 0;
            dailyStats[date].sources.add(lead.source);
        });

        const stats = Object.entries(dailyStats).map(([date, data]) => ({
            date,
            leads_generated: data.count,
            avg_score: Math.round((data.totalScore / data.count) * 100) / 100,
            sources_used: data.sources.size
        }));

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch daily stats' });
    }
});

// Geographic distribution
router.get('/geographic-distribution', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: geoData } = await supabase
            .from('leads')
            .select('city, country')
            .eq('user_id', userId)
            .not('city', 'is', null);

        const locations: { [key: string]: number } = {};
        const total = geoData?.length || 0;

        geoData?.forEach(lead => {
            const location = lead.country ? `${lead.city}, ${lead.country}` : lead.city;
            locations[location] = (locations[location] || 0) + 1;
        });

        const distribution = Object.entries(locations)
            .map(([location, count]) => ({
                location,
                count,
                percentage: total ? Math.round((count / total) * 10000) / 100 : 0
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10); // Top 10 locations

        res.json({
            success: true,
            data: distribution
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch geographic distribution' });
    }
});

// Lead score distribution
router.get('/score-distribution', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: scoreData } = await supabase
            .from('leads')
            .select('lead_score')
            .eq('user_id', userId);

        const distribution = {
            high: 0,    // 80-100
            medium: 0,  // 40-79
            low: 0      // 0-39
        };

        scoreData?.forEach(lead => {
            const score = lead.lead_score || 0;
            if (score >= 80) distribution.high++;
            else if (score >= 40) distribution.medium++;
            else distribution.low++;
        });

        res.json({
            success: true,
            data: distribution
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch score distribution' });
    }
});

// Recent activity
router.get('/recent-activity', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { limit = 10 } = req.query;

        const { data: recentLeads } = await supabase
            .from('leads')
            .select('id, name, company_name, created_at, updated_at, contact_status, source')
            .eq('user_id', userId)
            .order('updated_at', { ascending: false })
            .limit(Number(limit));

        const activity = recentLeads?.map(lead => ({
            type: 'lead_updated',
            lead_id: lead.id,
            lead_name: lead.name,
            company_name: lead.company_name,
            status: lead.contact_status,
            source: lead.source,
            timestamp: lead.updated_at
        }));

        res.json({
            success: true,
            data: activity || []
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch recent activity' });
    }
});

export default router;