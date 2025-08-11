import { Router } from 'express';
import { EmailService } from '../services/emailService';
import { supabase } from '../config/database';

const router = Router();
const emailService = new EmailService();

// Create email template
router.post('/templates', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { name, subject, body, variables } = req.body;

        if (!name || !subject || !body) {
            return res.status(400).json({ error: 'Name, subject, and body are required' });
        }

        const template = await emailService.createTemplate(userId, {
            name,
            subject,
            body,
            variables: variables || []
        });

        res.status(201).json({
            success: true,
            data: template,
            message: 'Template created successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create template' });
    }
});

// Get all templates
router.get('/templates', async (req, res) => {
    try {
        const userId = req.user!.id;
        const templates = await emailService.getTemplates(userId);

        res.json({
            success: true,
            data: templates
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch templates' });
    }
});

// Create email campaign
router.post('/campaigns', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { name, template_id, lead_ids, scheduled_at } = req.body;

        if (!name || !template_id || !lead_ids || !Array.isArray(lead_ids)) {
            return res.status(400).json({ error: 'Name, template_id, and lead_ids array are required' });
        }

        // Verify template belongs to user
        const { data: template, error: templateError } = await supabase
            .from('email_templates')
            .select('id')
            .eq('id', template_id)
            .eq('user_id', userId)
            .single();

        if (templateError || !template) {
            return res.status(404).json({ error: 'Template not found' });
        }

        // Verify leads belong to user
        const { count: leadsCount } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .in('id', lead_ids);

        if (leadsCount !== lead_ids.length) {
            return res.status(400).json({ error: 'Some leads not found or not accessible' });
        }

        const campaign = await emailService.createCampaign(userId, {
            name,
            template_id,
            lead_ids,
            status: scheduled_at ? 'scheduled' : 'draft',
            scheduled_at
        });

        res.status(201).json({
            success: true,
            data: campaign,
            message: 'Campaign created successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create campaign' });
    }
});

// Get all campaigns
router.get('/campaigns', async (req, res) => {
    try {
        const userId = req.user!.id;
        const campaigns = await emailService.getCampaigns(userId);

        res.json({
            success: true,
            data: campaigns
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch campaigns' });
    }
});

// Send campaign
router.post('/campaigns/:id/send', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;

        // Verify campaign belongs to user
        const { data: campaign, error: campaignError } = await supabase
            .from('email_campaigns')
            .select('*')
            .eq('id', id)
            .eq('user_id', userId)
            .single();

        if (campaignError || !campaign) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        if (campaign.status !== 'draft') {
            return res.status(400).json({ error: 'Campaign already sent or in progress' });
        }

        // Start sending emails (async)
        emailService.sendBulkEmails(id, userId).catch(error => {
            console.error('Campaign send failed:', error);
        });

        res.json({
            success: true,
            message: 'Campaign sending started',
            data: { campaign_id: id, status: 'sending' }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to start campaign' });
    }
});

// Send single email to lead
router.post('/send-single', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { lead_id, template_id, subject, custom_message } = req.body;

        if (!lead_id || (!template_id && !subject)) {
            return res.status(400).json({ error: 'lead_id and either template_id or subject required' });
        }

        // Get lead
        const { data: lead, error: leadError } = await supabase
            .from('leads')
            .select('*')
            .eq('id', lead_id)
            .eq('user_id', userId)
            .single();

        if (leadError || !lead) {
            return res.status(404).json({ error: 'Lead not found' });
        }

        if (!lead.email) {
            return res.status(400).json({ error: 'Lead has no email address' });
        }

        let emailSubject = subject;
        let emailBody = custom_message;

        // If using template
        if (template_id) {
            const { data: template, error: templateError } = await supabase
                .from('email_templates')
                .select('*')
                .eq('id', template_id)
                .eq('user_id', userId)
                .single();

            if (templateError || !template) {
                return res.status(404).json({ error: 'Template not found' });
            }

            emailSubject = template.subject;
            emailBody = template.body;
        }

        // Personalize content
        const personalizedSubject = emailSubject
            .replace(/{{name}}/g, lead.name || 'there')
            .replace(/{{company}}/g, lead.company_name || 'your company');

        const personalizedBody = emailBody
            .replace(/{{name}}/g, lead.name || 'there')
            .replace(/{{company}}/g, lead.company_name || 'your company')
            .replace(/{{industry}}/g, lead.industry || 'your industry');

        const success = await emailService.sendEmail({
            to: lead.email,
            subject: personalizedSubject,
            html: personalizedBody,
            leadId: lead.id
        });

        if (success) {
            // Update lead status
            await supabase
                .from('leads')
                .update({ 
                    contact_status: 'contacted',
                    last_contacted_at: new Date().toISOString()
                })
                .eq('id', lead_id);

            res.json({
                success: true,
                message: 'Email sent successfully',
                data: { lead_id, email: lead.email }
            });
        } else {
            res.status(500).json({ error: 'Failed to send email' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Failed to send email' });
    }
});

// Get campaign statistics
router.get('/campaigns/:id/stats', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;

        // Get campaign
        const { data: campaign, error: campaignError } = await supabase
            .from('email_campaigns')
            .select('*')
            .eq('id', id)
            .eq('user_id', userId)
            .single();

        if (campaignError || !campaign) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        // Get delivery stats
        const { count: totalSent } = await supabase
            .from('email_deliveries')
            .select('*', { count: 'exact', head: true })
            .eq('campaign_id', id)
            .eq('status', 'sent');

        const { count: totalFailed } = await supabase
            .from('email_deliveries')
            .select('*', { count: 'exact', head: true })
            .eq('campaign_id', id)
            .eq('status', 'failed');

        const stats = {
            campaign_name: campaign.name,
            status: campaign.status,
            total_leads: campaign.lead_ids.length,
            emails_sent: totalSent || 0,
            emails_failed: totalFailed || 0,
            send_rate: campaign.lead_ids.length > 0 
                ? Math.round(((totalSent || 0) / campaign.lead_ids.length) * 100) 
                : 0,
            created_at: campaign.created_at,
            completed_at: campaign.completed_at
        };

        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch campaign stats' });
    }
});

// Test email configuration
router.get('/test-config', async (req, res) => {
    try {
        const isConfigured = await emailService.testEmailConfiguration();
        
        res.json({
            success: true,
            data: {
                configured: isConfigured,
                smtp_host: process.env.SMTP_HOST || 'Not configured',
                smtp_user: process.env.SMTP_USER || 'Not configured'
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to test email configuration' });
    }
});

export default router;