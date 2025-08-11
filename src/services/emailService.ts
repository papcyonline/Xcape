import nodemailer from 'nodemailer';
import { supabase } from '../config/database';

interface EmailTemplate {
    id: string;
    name: string;
    subject: string;
    body: string;
    variables: string[];
}

interface EmailCampaign {
    id: string;
    name: string;
    template_id: string;
    lead_ids: string[];
    status: 'draft' | 'scheduled' | 'sending' | 'completed' | 'paused';
    scheduled_at?: string;
}

interface SendEmailParams {
    to: string;
    subject: string;
    html: string;
    text?: string;
    leadId?: string;
    campaignId?: string;
}

export class EmailService {
    private transporter;

    constructor() {
        this.transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: parseInt(process.env.SMTP_PORT || '587'),
            secure: false,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
    }

    async sendEmail(params: SendEmailParams): Promise<boolean> {
        try {
            const mailOptions = {
                from: `"Lead Generator" <${process.env.SMTP_USER}>`,
                to: params.to,
                subject: params.subject,
                html: params.html,
                text: params.text || this.stripHtml(params.html)
            };

            const result = await this.transporter.sendMail(mailOptions);
            
            // Log email delivery
            if (params.leadId) {
                await this.logEmailDelivery({
                    lead_id: params.leadId,
                    campaign_id: params.campaignId,
                    status: 'sent',
                    sent_at: new Date().toISOString()
                });
            }

            return true;
        } catch (error) {
            console.error('Email send failed:', error);
            
            // Log failure
            if (params.leadId) {
                await this.logEmailDelivery({
                    lead_id: params.leadId,
                    campaign_id: params.campaignId,
                    status: 'failed',
                    error_message: error.message
                });
            }
            
            return false;
        }
    }

    async sendBulkEmails(campaignId: string, userId: string): Promise<{ sent: number; failed: number }> {
        try {
            // Get campaign details
            const { data: campaign, error: campaignError } = await supabase
                .from('email_campaigns')
                .select('*, email_templates(*)')
                .eq('id', campaignId)
                .eq('user_id', userId)
                .single();

            if (campaignError || !campaign) {
                throw new Error('Campaign not found');
            }

            // Get leads for this campaign
            const { data: leads, error: leadsError } = await supabase
                .from('leads')
                .select('*')
                .eq('user_id', userId)
                .in('id', campaign.lead_ids)
                .not('email', 'is', null);

            if (leadsError) {
                throw new Error('Failed to fetch leads');
            }

            // Update campaign status
            await supabase
                .from('email_campaigns')
                .update({ status: 'sending' })
                .eq('id', campaignId);

            let sent = 0;
            let failed = 0;

            // Send emails with delay to avoid rate limits
            for (const lead of leads || []) {
                try {
                    const personalizedContent = this.personalizeTemplate(
                        campaign.email_templates.body,
                        lead
                    );

                    const personalizedSubject = this.personalizeTemplate(
                        campaign.email_templates.subject,
                        lead
                    );

                    const success = await this.sendEmail({
                        to: lead.email,
                        subject: personalizedSubject,
                        html: personalizedContent,
                        leadId: lead.id,
                        campaignId: campaignId
                    });

                    if (success) sent++;
                    else failed++;

                    // Delay between emails (1 second)
                    await this.sleep(1000);

                } catch (error) {
                    console.error(`Failed to send email to ${lead.email}:`, error);
                    failed++;
                }
            }

            // Update campaign status
            await supabase
                .from('email_campaigns')
                .update({ 
                    status: 'completed',
                    sent_count: sent,
                    completed_at: new Date().toISOString()
                })
                .eq('id', campaignId);

            return { sent, failed };

        } catch (error) {
            console.error('Bulk email send failed:', error);
            
            // Update campaign status to failed
            await supabase
                .from('email_campaigns')
                .update({ status: 'failed' })
                .eq('id', campaignId);

            throw error;
        }
    }

    private personalizeTemplate(template: string, lead: any): string {
        let personalized = template;

        // Replace common variables
        const variables = {
            '{{name}}': lead.name || 'there',
            '{{company}}': lead.company_name || 'your company',
            '{{industry}}': lead.industry || 'your industry',
            '{{city}}': lead.city || 'your area',
            '{{pain_points}}': lead.pain_points?.join(', ') || 'business challenges'
        };

        Object.entries(variables).forEach(([variable, value]) => {
            personalized = personalized.replace(new RegExp(variable, 'g'), value);
        });

        return personalized;
    }

    private async logEmailDelivery(delivery: any): Promise<void> {
        try {
            await supabase
                .from('email_deliveries')
                .insert(delivery);
        } catch (error) {
            console.error('Failed to log email delivery:', error);
        }
    }

    private stripHtml(html: string): string {
        return html.replace(/<[^>]*>/g, '');
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async createTemplate(userId: string, template: Omit<EmailTemplate, 'id'>): Promise<EmailTemplate> {
        const { data, error } = await supabase
            .from('email_templates')
            .insert({
                ...template,
                user_id: userId
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to create template: ${error.message}`);
        }

        return data;
    }

    async getTemplates(userId: string): Promise<EmailTemplate[]> {
        const { data, error } = await supabase
            .from('email_templates')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (error) {
            throw new Error(`Failed to fetch templates: ${error.message}`);
        }

        return data || [];
    }

    async createCampaign(userId: string, campaign: Omit<EmailCampaign, 'id'>): Promise<EmailCampaign> {
        const { data, error } = await supabase
            .from('email_campaigns')
            .insert({
                ...campaign,
                user_id: userId,
                sent_count: 0,
                opened_count: 0,
                clicked_count: 0,
                replied_count: 0
            })
            .select()
            .single();

        if (error) {
            throw new Error(`Failed to create campaign: ${error.message}`);
        }

        return data;
    }

    async getCampaigns(userId: string): Promise<EmailCampaign[]> {
        const { data, error } = await supabase
            .from('email_campaigns')
            .select('*, email_templates(name, subject)')
            .eq('user_id', userId)
            .order('created_at', { ascending: false });

        if (error) {
            throw new Error(`Failed to fetch campaigns: ${error.message}`);
        }

        return data || [];
    }

    async testEmailConfiguration(): Promise<boolean> {
        try {
            await this.transporter.verify();
            return true;
        } catch (error) {
            console.error('Email configuration test failed:', error);
            return false;
        }
    }
}