// src/services/leadGenerationService.ts - Enhanced with Hunter.io email finding
import { supabase } from '../config/database';
import { ApifyService } from './apifyService';
import { SerperService } from './serperService';
import { AIService } from './aiService';
import { HunterService } from './hunterService';
import { LeadGenerationParams, Lead } from '../types';

export class LeadGenerationService {
    private apify: ApifyService;
    private serper: SerperService;
    private ai: AIService;
    private hunter: HunterService;

    constructor() {
        this.apify = new ApifyService();
        this.serper = new SerperService();
        this.ai = new AIService();
        this.hunter = new HunterService();
    }

    // Enhanced method with progress tracking and email finding
    async generateLeadsWithProgress(
        params: LeadGenerationParams,
        userId: string,
        requestId: string,
        progressCallback?: (progress: number, message: string, leads_count?: number) => Promise<void>
    ): Promise<Lead[]> {
        try {
            // Progress: 5% - Initial validation
            await this.updateProgress(5, 'Validating user quota and parameters...', progressCallback);

            const canGenerate = await this.checkUserQuota(userId, params.requested_count || 10);
            if (!canGenerate) {
                throw new Error('Lead generation quota exceeded. Please upgrade your plan.');
            }

            await this.updateRequestStatus(requestId, 'processing');

            // Progress: 10% - Setup complete
            await this.updateProgress(10, 'Setup complete, starting lead search...', progressCallback);

            const targetCount = params.requested_count || 10;
            const contactableLeads: Lead[] = [];
            let attempts = 0;
            const maxAttempts = 5;

            while (contactableLeads.length < targetCount && attempts < maxAttempts) {
                attempts++;
                const batchLeads: Lead[] = [];

                // Progress: 15-35% - Apify search (if enabled)
                const apifyProgress = 15 + (attempts - 1) * 4;
                await this.updateProgress(apifyProgress, `Search attempt ${attempts}/5 - Checking business directories...`, progressCallback);

                // APIFY SEARCH (currently disabled for testing)
                try {
                    const apifyResults = await this.apify.searchBusinesses({
                        query: `${params.niche} ${params.keywords?.join(' ')}`,
                        location: params.location,
                        maxResults: 50
                    });

                    if (apifyResults?.length > 0) {
                        await this.updateProgress(apifyProgress + 2, `Found ${apifyResults.length} potential leads from directories...`, progressCallback);
                        const apifyLeads = await this.processApifyResults(apifyResults, params, userId, requestId);
                        batchLeads.push(...apifyLeads);
                    }
                } catch (error) {
                    console.error('Apify disabled for testing');
                    await this.updateProgress(apifyProgress + 2, 'Business directory search skipped...', progressCallback);
                }

                // Progress: 35-50% - Serper search
                const serperProgress = 35 + (attempts - 1) * 3;
                await this.updateProgress(serperProgress, `Search attempt ${attempts}/5 - Searching web for companies...`, progressCallback);

                try {
                    console.log('📍 Searching with Serper...');
                    const serperQuery = `${params.niche} companies ${params.keywords?.join(' ')} ${params.location}`;
                    const serperResults = await this.serper.searchBusinesses({
                        query: serperQuery,
                        location: params.location,
                        num: 50
                    });

                    console.log(`🔍 Serper results: ${serperResults?.length || 0}`);

                    if (serperResults?.length > 0) {
                        await this.updateProgress(serperProgress + 2, `Found ${serperResults.length} companies from web search...`, progressCallback);
                        const serperLeads = await this.processSerperResults(serperResults, params, userId, requestId);
                        batchLeads.push(...serperLeads);
                        console.log(`✅ Serper leads processed: ${serperLeads.length}`);
                    }
                } catch (error: any) {
                    console.error('❌ Serper error:', error?.message);
                    await this.updateProgress(serperProgress + 2, 'Web search encountered an error, continuing...', progressCallback);
                }

                // Progress: 50-65% - Email finding with Hunter.io
                await this.updateProgress(50 + (attempts - 1) * 3, 'Finding email addresses...', progressCallback);

                if (batchLeads.length > 0) {
                    const leadsWithEmails = await this.findEmailsForLeads(batchLeads, progressCallback);

                    // Replace the batch with email-enhanced leads
                    batchLeads.splice(0, batchLeads.length, ...leadsWithEmails);

                    console.log(`📧 Leads with emails found: ${leadsWithEmails.filter(l => l.email).length}/${leadsWithEmails.length}`);
                }

                // Progress: 65-70% - Processing and filtering
                await this.updateProgress(65 + (attempts - 1) * 1, 'Processing and filtering results...', progressCallback);

                const contactableBatch = batchLeads.filter(lead => lead.email || lead.phone);
                console.log(`📞 Contactable leads in batch: ${contactableBatch.length}`);

                const uniqueContactable = this.removeDuplicates([...contactableLeads, ...contactableBatch]);
                contactableLeads.splice(0, contactableLeads.length, ...uniqueContactable);

                console.log(`📊 Total contactable leads: ${contactableLeads.length}/${targetCount}`);

                await this.updateProgress(
                    70 + (attempts - 1) * 1,
                    `Found ${contactableLeads.length} contactable leads so far...`,
                    progressCallback,
                    contactableLeads.length
                );

                // Break if we have enough leads
                if (contactableLeads.length >= targetCount) {
                    break;
                }
            }

            // Progress: 75% - Finalizing lead selection
            await this.updateProgress(75, 'Finalizing lead selection...', progressCallback);
            const finalLeads = contactableLeads.slice(0, targetCount);
            console.log(`🎯 Final leads to save: ${finalLeads.length}`);

            // Progress: 75-85% - AI Enhancement
            await this.updateProgress(78, 'Enhancing leads with AI insights...', progressCallback);
            const enrichedLeads = await this.enrichLeadsWithAI(finalLeads, progressCallback);

            // Progress: 90% - Saving leads
            await this.updateProgress(90, 'Saving leads to database...', progressCallback);
            const savedLeads = await this.saveLeads(enrichedLeads);

            // Progress: 95% - Updating quotas
            await this.updateProgress(95, 'Updating user quota...', progressCallback);
            await this.updateUserQuota(userId, savedLeads.length);
            await this.updateRequestStatus(requestId, 'completed', savedLeads.length);

            // Progress: 100% - Complete
            await this.updateProgress(100, `Successfully generated ${savedLeads.length} leads!`, progressCallback, savedLeads.length);

            console.log(`🎉 Successfully saved ${savedLeads.length} leads`);
            return savedLeads;

        } catch (error: any) {
            console.error('💥 Lead generation failed:', error?.message);
            await this.updateRequestStatus(requestId, 'failed', 0, error?.message);

            // Update progress to show failure
            if (progressCallback) {
                await progressCallback(0, `Lead generation failed: ${error?.message}`);
            }

            throw error;
        }
    }

    // NEW: Find emails for leads using Hunter.io
    private async findEmailsForLeads(leads: Lead[], progressCallback?: (progress: number, message: string) => Promise<void>): Promise<Lead[]> {
        const enhancedLeads: Lead[] = [];

        for (let i = 0; i < leads.length; i++) {
            const lead = leads[i];

            // Update progress
            const emailProgress = 50 + Math.floor((i / leads.length) * 15);
            await this.updateProgress(
                emailProgress,
                `Finding email ${i + 1}/${leads.length} for ${lead.company_name}...`,
                progressCallback
            );

            let emailFound = false;

            try {
                if (lead.website) {
                    // Extract domain from website
                    const domain = this.extractDomain(lead.website);

                    if (domain) {
                        // Try to find contact email for the company
                        const contactEmail = await this.hunter.findCompanyContactEmail(domain, lead.company_name || '');

                        if (contactEmail) {
                            lead.email = contactEmail;
                            lead.email_verified = true;
                            emailFound = true;
                            console.log(`✅ Found email for ${lead.company_name}: ${contactEmail}`);
                        } else {
                            // If no contact email found, try to find any email from the domain
                            const domainEmails = await this.hunter.searchDomainEmails(domain, 3);
                            if (domainEmails.length > 0) {
                                lead.email = domainEmails[0];
                                lead.email_verified = true;
                                emailFound = true;
                                console.log(`✅ Found domain email for ${lead.company_name}: ${domainEmails[0]}`);
                            }
                        }
                    }
                }

                // If we found an email, increase the lead score
                if (emailFound) {
                    lead.lead_score = (lead.lead_score || 50) + 20;
                    lead.data_quality_score = (lead.data_quality_score || 50) + 30;
                }

            } catch (error) {
                console.warn(`❌ Email finding failed for ${lead.company_name}:`, error);
            }

            enhancedLeads.push(lead);

            // Small delay to respect Hunter.io rate limits
            if (i < leads.length - 1) {
                await this.delay(100); // 100ms delay between requests
            }
        }

        const emailCount = enhancedLeads.filter(lead => lead.email).length;
        console.log(`📧 Email finding complete: ${emailCount}/${leads.length} leads now have emails`);

        return enhancedLeads;
    }

    // Helper method to extract domain from URL
    private extractDomain(url: string): string | null {
        try {
            if (!url) return null;

            // Remove protocol
            let domain = url.replace(/^https?:\/\//, '');

            // Remove www.
            domain = domain.replace(/^www\./, '');

            // Remove path, query params, etc.
            domain = domain.split('/')[0];
            domain = domain.split('?')[0];
            domain = domain.split('#')[0];

            return domain.toLowerCase();
        } catch (error) {
            return null;
        }
    }

    // Helper method to add delays
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Helper method to update progress
    private async updateProgress(
        progress: number,
        message: string,
        progressCallback?: (progress: number, message: string, leads_count?: number) => Promise<void>,
        leads_count?: number
    ) {
        console.log(`📈 Progress: ${progress}% - ${message}`);
        if (progressCallback) {
            await progressCallback(progress, message, leads_count);
        }
    }

    // Your original method - updated with email finding
    async generateLeads(params: LeadGenerationParams, userId: string, requestId: string): Promise<Lead[]> {
        try {
            const canGenerate = await this.checkUserQuota(userId, params.requested_count || 10);
            if (!canGenerate) {
                throw new Error('Lead generation quota exceeded. Please upgrade your plan.');
            }

            await this.updateRequestStatus(requestId, 'processing');

            const targetCount = params.requested_count || 10;
            const contactableLeads: Lead[] = [];
            let attempts = 0;
            const maxAttempts = 5;

            while (contactableLeads.length < targetCount && attempts < maxAttempts) {
                attempts++;
                const batchLeads: Lead[] = [];

                // Try Serper search
                try {
                    console.log('📍 Searching with Serper...');
                    const serperQuery = `${params.niche} companies ${params.keywords?.join(' ')} ${params.location}`;
                    const serperResults = await this.serper.searchBusinesses({
                        query: serperQuery,
                        location: params.location,
                        num: 50
                    });

                    console.log(`🔍 Serper results: ${serperResults?.length || 0}`);

                    if (serperResults?.length > 0) {
                        const serperLeads = await this.processSerperResults(serperResults, params, userId, requestId);
                        batchLeads.push(...serperLeads);
                        console.log(`✅ Serper leads processed: ${serperLeads.length}`);
                    }
                } catch (error: any) {
                    console.error('❌ Serper error:', error?.message);
                }

                // Find emails for the batch
                if (batchLeads.length > 0) {
                    const leadsWithEmails = await this.findEmailsForLeads(batchLeads);
                    batchLeads.splice(0, batchLeads.length, ...leadsWithEmails);
                }

                const contactableBatch = batchLeads.filter(lead => lead.email || lead.phone);
                console.log(`📞 Contactable leads in batch: ${contactableBatch.length}`);

                const uniqueContactable = this.removeDuplicates([...contactableLeads, ...contactableBatch]);
                contactableLeads.splice(0, contactableLeads.length, ...uniqueContactable);

                console.log(`📊 Total contactable leads: ${contactableLeads.length}/${targetCount}`);
            }

            const finalLeads = contactableLeads.slice(0, targetCount);
            console.log(`🎯 Final leads to save: ${finalLeads.length}`);

            const enrichedLeads = await this.enrichLeadsWithAI(finalLeads);
            const savedLeads = await this.saveLeads(enrichedLeads);

            await this.updateUserQuota(userId, savedLeads.length);
            await this.updateRequestStatus(requestId, 'completed', savedLeads.length);

            console.log(`🎉 Successfully saved ${savedLeads.length} leads`);
            return savedLeads;

        } catch (error: any) {
            console.error('💥 Lead generation failed:', error?.message);
            await this.updateRequestStatus(requestId, 'failed', 0, error?.message);
            throw error;
        }
    }

    // Enhanced AI enrichment with progress updates
    private async enrichLeadsWithAI(leads: Lead[], progressCallback?: (progress: number, message: string) => Promise<void>): Promise<Lead[]> {
        const enrichedLeads = [];
        const totalLeads = leads.length;

        for (let i = 0; i < leads.length; i++) {
            const lead = leads[i];

            // Update progress for AI enrichment (78-85% range)
            const aiProgress = 78 + Math.floor((i / totalLeads) * 7);
            await this.updateProgress(
                aiProgress,
                `Enhancing lead ${i + 1}/${totalLeads} with AI insights...`,
                progressCallback
            );

            try {
                const enrichment = await this.ai.enrichLeadData({
                    companyName: lead.company_name || '',
                    industry: lead.industry,
                    location: lead.city,
                    website: lead.website || undefined
                });

                enrichedLeads.push({
                    ...lead,
                    pain_points: enrichment.pain_points,
                    business_needs: enrichment.business_needs,
                    buying_signals: enrichment.buying_signals,
                    lead_score: enrichment.lead_score,
                    industry: enrichment.industry,
                    company_size: enrichment.company_size
                });

            } catch (error) {
                console.warn(`AI enrichment failed for ${lead.company_name}:`, error);
                enrichedLeads.push(lead);
            }
        }

        return enrichedLeads;
    }

    // All your existing methods remain the same...
    // (I'm keeping this shorter since the rest of your methods don't need changes)

    async getGenerationStatus(requestId: string): Promise<any> {
        const { data, error } = await supabase
            .from('lead_generation_requests')
            .select('*')
            .eq('id', requestId)
            .single();

        if (error) {
            throw new Error(`Failed to get status: ${error.message}`);
        }

        return {
            status: this.mapStatus(data.status),
            progress: this.calculateProgress(data),
            message: this.getStatusMessage(data),
            job_id: data.id,
            leads_count: data.generated_count,
            error_message: data.error_message
        };
    }

    // [All your existing private methods remain exactly the same - I'm just showing the key ones that changed]

    private async processSerperResults(results: any[], params: LeadGenerationParams, userId: string, requestId: string): Promise<Lead[]> {
        return results.map(result => ({
            id: '',
            user_id: userId,
            request_id: requestId,
            name: this.extractContactName(result.title),
            company_name: result.title,
            email: undefined, // Will be filled by Hunter.io
            phone: result.phone || undefined,
            website: result.link || undefined,
            city: this.extractCity(result.address, params.location),
            country: this.extractCountry(params.location),
            industry: params.niche,
            pain_points: [],
            lead_score: this.calculateInitialScore(result),
            source: 'serper',
            contact_status: 'not_contacted',
            notes: result.snippet || undefined,
            email_verified: false,
            phone_verified: false,
            data_quality_score: 50,
            business_needs: [],
            buying_signals: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        }));
    }
    // Add these methods to your LeadGenerationService class

    private async processApifyResults(results: any[], params: LeadGenerationParams, userId: string, requestId: string): Promise<Lead[]> {
        return results.map(result => ({
            id: '',
            user_id: userId,
            request_id: requestId,
            name: this.extractContactName(result.name),
            company_name: result.name,
            email: result.email || undefined, // Will be enhanced by Hunter.io
            phone: result.phone || undefined,
            website: result.website || undefined,
            city: this.extractCity(result.address, params.location),
            country: this.extractCountry(params.location),
            industry: params.niche,
            pain_points: [],
            lead_score: this.calculateInitialScore(result),
            source: 'apify',
            contact_status: 'not_contacted',
            email_verified: false,
            phone_verified: false,
            data_quality_score: 50,
            business_needs: [],
            buying_signals: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        }));
    }
    // [Keep all your other existing methods exactly as they are...]
    private async checkUserQuota(userId: string, requestedCount: number): Promise<boolean> {
        try {
            const { data: userData, error } = await supabase
                .from('users')
                .select('leads_used, leads_quota')
                .eq('id', userId)
                .single();

            if (error) return false;

            const currentUsage = userData.leads_used || 0;
            const quota = userData.leads_quota || 100;
            return (currentUsage + requestedCount) <= quota;
        } catch (error) {
            return false;
        }
    }

    private async updateUserQuota(userId: string, leadsGenerated: number): Promise<void> {
        try {
            const { data: userData, error: userError } = await supabase
                .from('users')
                .select('leads_used')
                .eq('id', userId)
                .single();

            if (userError) return;

            const newUsage = (userData.leads_used || 0) + leadsGenerated;

            await supabase
                .from('users')
                .update({
                    leads_used: newUsage,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId);
        } catch (error) {
            // Handle error
        }
    }

    private removeDuplicates(leads: Lead[]): Lead[] {
        const seen = new Set();
        return leads.filter(lead => {
            const key = lead.company_name?.toLowerCase().trim();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    private async saveLeads(leads: Lead[]): Promise<Lead[]> {
        const leadsToInsert = leads.map(lead => ({
            user_id: lead.user_id,
            request_id: lead.request_id,
            name: lead.name,
            company_name: lead.company_name,
            email: lead.email || null,
            phone: lead.phone || null,
            website: lead.website || null,
            linkedin_url: lead.linkedin_url || null,
            city: lead.city,
            country: lead.country,
            industry: lead.industry,
            pain_points: lead.pain_points,
            business_needs: lead.business_needs,
            buying_signals: lead.buying_signals,
            lead_score: lead.lead_score,
            source: lead.source,
            contact_status: lead.contact_status,
            notes: lead.notes || null,
            email_verified: lead.email_verified,
            phone_verified: lead.phone_verified,
            data_quality_score: lead.data_quality_score
        }));

        const { data, error } = await supabase
            .from('leads')
            .insert(leadsToInsert)
            .select();

        if (error) {
            throw new Error(`Failed to save leads: ${error.message}`);
        }

        return data || [];
    }

    private async updateRequestStatus(requestId: string, status: string, generatedCount?: number, errorMessage?: string) {
        const update: any = { status };

        if (generatedCount !== undefined) {
            update.generated_count = generatedCount;
        }

        if (status === 'completed') {
            update.completed_at = new Date().toISOString();
        }

        if (errorMessage) {
            update.error_message = errorMessage;
        }

        await supabase
            .from('lead_generation_requests')
            .update(update)
            .eq('id', requestId);
    }

    private mapStatus(dbStatus: string): 'pending' | 'in_progress' | 'completed' | 'failed' {
        switch (dbStatus) {
            case 'processing': return 'in_progress';
            case 'completed': return 'completed';
            case 'failed': return 'failed';
            default: return 'pending';
        }
    }

    private calculateProgress(data: any): number {
        if (data.status === 'completed') return 100;
        if (data.status === 'failed') return 0;
        if (data.status === 'processing') {
            const startTime = new Date(data.created_at).getTime();
            const now = Date.now();
            const elapsed = now - startTime;
            const estimatedTotal = 60000;
            return Math.min(Math.floor((elapsed / estimatedTotal) * 100), 95);
        }
        return 0;
    }

    private getStatusMessage(data: any): string {
        if (data.status === 'completed') {
            return `Successfully generated ${data.generated_count || 0} leads`;
        }
        if (data.status === 'failed') {
            return data.error_message || 'Lead generation failed';
        }
        if (data.status === 'processing') {
            return 'Generating leads...';
        }
        return 'Waiting to start...';
    }

    private extractContactName(companyName: string): string {
        return `Contact at ${companyName}`;
    }

    private extractCity(address: string | null, location: string): string | undefined {
        if (address) {
            const parts = address.split(',');
            return parts[parts.length - 2]?.trim() || undefined;
        }

        const locationParts = location?.split(',') || [];
        return locationParts[0]?.trim() || undefined;
    }

    private extractCountry(location: string): string | undefined {
        const locationParts = location?.split(',') || [];
        const lastPart = locationParts[locationParts.length - 1]?.trim();

        if (lastPart?.length === 2) {
            return lastPart.toUpperCase();
        }

        return lastPart || 'US';
    }

    private calculateInitialScore(result: any): number {
        let score = 50;

        if (result.phone) score += 15;
        if (result.website) score += 15;
        if (result.rating && result.rating > 4) score += 10;
        if (result.address) score += 10;

        return Math.min(score, 100);
    }
}