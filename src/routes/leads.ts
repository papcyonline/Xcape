// src/routes/leads.ts
import { Router } from 'express';
import { supabase } from '../config/database';
import { LeadGenerationParams } from '../types';
import { LeadGenerationService } from '../services/leadGenerationService';

const router = Router();
const leadGenService = new LeadGenerationService();

// NEW: Job-based lead generation with progress tracking
router.post('/generate-job', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { audience, categories, keywords, niche, location, requested_count = 10 }: LeadGenerationParams = req.body;

        if (!audience || !niche) {
            return res.status(400).json({ error: 'Audience and niche are required' });
        }

        // Check quota
        if (req.user!.leads_used + requested_count > req.user!.leads_quota) {
            return res.status(403).json({ error: 'Quota exceeded' });
        }

        // Create lead generation request
        const { data: request, error: requestError } = await supabase
            .from('lead_generation_requests')
            .insert({
                user_id: userId,
                audience,
                categories: categories || [],
                keywords: keywords || [],
                niche,
                location,
                requested_count,
                status: 'pending'
            })
            .select()
            .single();

        if (requestError) {
            return res.status(500).json({ error: 'Failed to create request' });
        }

        // Start lead generation process with progress tracking
        processLeadGenerationJob(request.id, {
            audience,
            categories: categories || [],
            keywords: keywords || [],
            niche,
            location,
            requested_count
        }, userId).catch(error => {
            console.error(`Job ${request.id} failed:`, error);
        });

        res.json({
            job_id: request.id,
            status: 'pending',
            message: 'Lead generation job started'
        });
    } catch (error) {
        console.error('Error creating lead generation job:', error);
        res.status(500).json({ error: 'Failed to start lead generation job' });
    }
});

// NEW: Get job status with progress
router.get('/job/:jobId/status', async (req, res) => {
    try {
        const { jobId } = req.params;
        const userId = req.user!.id;

        // Check if job exists and belongs to user
        const { data: job, error } = await supabase
            .from('lead_generation_requests')
            .select('*')
            .eq('id', jobId)
            .eq('user_id', userId)
            .single();

        if (error || !job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        // Use the service to get formatted status
        const status = await leadGenService.getGenerationStatus(jobId);

        res.json(status);
    } catch (error) {
        console.error('Error getting job status:', error);
        res.status(500).json({ error: 'Failed to get job status' });
    }
});

// NEW: Get user's job history
router.get('/jobs', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: jobs, error } = await supabase
            .from('lead_generation_requests')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(10);

        if (error) {
            throw new Error(`Failed to get jobs: ${error.message}`);
        }

        // Format jobs for frontend
        const formattedJobs = jobs.map(job => ({
            job_id: job.id,
            status: mapJobStatus(job.status),
            progress: calculateJobProgress(job),
            message: getJobMessage(job),
            leads_count: job.generated_count,
            created_at: job.created_at,
            completed_at: job.completed_at,
            params: {
                audience: job.audience,
                niche: job.niche,
                location: job.location,
                requested_count: job.requested_count
            }
        }));

        res.json(formattedJobs);
    } catch (error) {
        console.error('Error getting user jobs:', error);
        res.status(500).json({ error: 'Failed to get jobs' });
    }
});

// Helper function to process lead generation job with progress
async function processLeadGenerationJob(
    requestId: string, 
    params: LeadGenerationParams, 
    userId: string
) {
    try {
        console.log(`🚀 Starting lead generation job ${requestId} for user ${userId}`);

        // Create progress callback to update the database
        const progressCallback = async (progress: number, message: string, leads_count?: number) => {
            console.log(`📈 Job ${requestId}: ${progress}% - ${message}`);
            
            // Update the request record with progress info
            const updateData: any = {
                status: progress === 100 ? 'completed' : progress === 0 && message.includes('failed') ? 'failed' : 'processing',
                updated_at: new Date().toISOString()
            };

            if (progress === 100 && leads_count) {
                updateData.generated_count = leads_count;
                updateData.completed_at = new Date().toISOString();
            }

            if (message.includes('failed')) {
                updateData.error_message = message;
                updateData.status = 'failed';
            }

            await supabase
                .from('lead_generation_requests')
                .update(updateData)
                .eq('id', requestId);
        };

        // Call the enhanced service method with progress tracking
        const leads = await leadGenService.generateLeadsWithProgress(
            params,
            userId,
            requestId,
            progressCallback
        );

        console.log(`✅ Job ${requestId} completed successfully with ${leads.length} leads`);

    } catch (error: any) {
        console.error(`❌ Job ${requestId} failed:`, error);
        
        // Update status to failed
        await supabase
            .from('lead_generation_requests')
            .update({
                status: 'failed',
                error_message: error.message,
                updated_at: new Date().toISOString()
            })
            .eq('id', requestId);
    }
}

// Helper functions for job status formatting
function mapJobStatus(dbStatus: string): 'pending' | 'in_progress' | 'completed' | 'failed' {
    switch (dbStatus) {
        case 'processing': return 'in_progress';
        case 'completed': return 'completed';
        case 'failed': return 'failed';
        default: return 'pending';
    }
}

function calculateJobProgress(job: any): number {
    if (job.status === 'completed') return 100;
    if (job.status === 'failed') return 0;
    if (job.status === 'processing') {
        // Estimate progress based on how long it's been running
        const startTime = new Date(job.created_at).getTime();
        const now = Date.now();
        const elapsed = now - startTime;
        const estimatedTotal = 60000; // 1 minute estimate
        return Math.min(Math.floor((elapsed / estimatedTotal) * 100), 95);
    }
    return 0;
}

function getJobMessage(job: any): string {
    if (job.status === 'completed') {
        return `Successfully generated ${job.generated_count || 0} leads`;
    }
    if (job.status === 'failed') {
        return job.error_message || 'Lead generation failed';
    }
    if (job.status === 'processing') {
        return 'Generating leads...';
    }
    return 'Waiting to start...';
}

// EXISTING ROUTES - Keep all your current functionality

// Generate leads with real services (your existing route)
router.post('/generate', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { audience, categories, keywords, niche, location, requested_count = 10 }: LeadGenerationParams = req.body;

        if (!audience || !categories || !keywords || !niche || !location) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Check quota
        if (req.user!.leads_used + requested_count > req.user!.leads_quota) {
            return res.status(403).json({ error: 'Quota exceeded' });
        }

        // Create lead generation request
        const { data: request, error: requestError } = await supabase
            .from('lead_generation_requests')
            .insert({
                user_id: userId,
                audience,
                categories,
                keywords,
                niche,
                location,
                requested_count,
                status: 'pending'
            })
            .select()
            .single();

        if (requestError) {
            return res.status(500).json({ error: 'Failed to create request' });
        }

        // Start lead generation process (async)
        leadGenService.generateLeads({
            audience,
            categories,
            keywords,
            niche,
            location,
            requested_count
        }, userId, request.id).catch(error => {
            console.error('Background lead generation failed:', error);
        });

        res.json({
            success: true,
            data: {
                request_id: request.id,
                status: 'processing',
                message: 'Lead generation started. Check status with /api/leads/status/:id'
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Lead generation failed' });
    }
});

// Get generation status (your existing route)
router.get('/status/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;

        const status = await leadGenService.getGenerationStatus(id);
        
        if (status.user_id !== userId) {
            return res.status(404).json({ error: 'Request not found' });
        }

        res.json({
            success: true,
            data: status
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to get status' });
    }
});

// Get all leads with filtering (your existing route)
router.get('/', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { 
            page = 1, 
            limit = 10, 
            search, 
            status, 
            industry, 
            source, 
            tags,
            score_min,
            score_max 
        } = req.query;
        
        const offset = (Number(page) - 1) * Number(limit);

        let query = supabase
            .from('leads')
            .select(`
                *,
                tags:lead_tags(
                    tag:tags(*)
                )
            `)
            .eq('user_id', userId);

        // Apply filters
        if (search) {
            query = query.or(`name.ilike.%${search}%,company_name.ilike.%${search}%,email.ilike.%${search}%`);
        }

        if (status) {
            query = query.eq('contact_status', status);
        }

        if (industry) {
            query = query.eq('industry', industry);
        }

        if (source) {
            query = query.eq('source', source);
        }

        if (score_min) {
            query = query.gte('lead_score', Number(score_min));
        }

        if (score_max) {
            query = query.lte('lead_score', Number(score_max));
        }
// Apply tag filter if specified
        if (tags) {
            const tagIds = Array.isArray(tags) ? tags : [tags];
            
            // Get lead IDs that have these tags
            const { data: taggedLeads } = await supabase
                .from('lead_tags')
                .select('lead_id')
                .in('tag_id', tagIds);
            
            if (taggedLeads && taggedLeads.length > 0) {
                const leadIds = taggedLeads.map((tl: any) => tl.lead_id);
                query = query.in('id', leadIds);
            } else {
                // No leads found with these tags, return empty result
                query = query.eq('id', 'no-results');
            }
        }

        const { data: leads, error } = await query
            .order('created_at', { ascending: false })
            .range(offset, offset + Number(limit) - 1);

        if (error) {
            throw error;
        }

        // Get total count with same filters
        let countQuery = supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId);

        // Apply same filters for count
        if (search) {
            countQuery = countQuery.or(`name.ilike.%${search}%,company_name.ilike.%${search}%,email.ilike.%${search}%`);
        }
        if (status) countQuery = countQuery.eq('contact_status', status);
        if (industry) countQuery = countQuery.eq('industry', industry);
        if (source) countQuery = countQuery.eq('source', source);
        if (score_min) countQuery = countQuery.gte('lead_score', Number(score_min));
        if (score_max) countQuery = countQuery.lte('lead_score', Number(score_max));

        const { count } = await countQuery;

        res.json({
            success: true,
            data: leads || [],
            total: count || 0,
            page: Number(page),
            limit: Number(limit),
            totalPages: Math.ceil((count || 0) / Number(limit)),
            filters: {
                search, status, industry, source, tags, score_min, score_max
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch leads' });
    }
});

// Get single lead (your existing route)
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;

        const { data: lead, error } = await supabase
            .from('leads')
            .select('*')
            .eq('id', id)
            .eq('user_id', userId)
            .single();

        if (error || !lead) {
            return res.status(404).json({ error: 'Lead not found' });
        }

        res.json({
            success: true,
            data: lead
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch lead' });
    }
});

// Update lead (your existing route)
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;
        const updates = req.body;

        const { data: lead, error } = await supabase
            .from('leads')
            .update({ ...updates, updated_at: new Date().toISOString() })
            .eq('id', id)
            .eq('user_id', userId)
            .select()
            .single();

        if (error || !lead) {
            return res.status(404).json({ error: 'Lead not found or update failed' });
        }

        res.json({
            success: true,
            data: lead,
            message: 'Lead updated successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update lead' });
    }
});

// Delete lead (your existing route)
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;

        const { error } = await supabase
            .from('leads')
            .delete()
            .eq('id', id)
            .eq('user_id', userId);

        if (error) {
            return res.status(404).json({ error: 'Lead not found or delete failed' });
        }

        res.json({
            success: true,
            message: 'Lead deleted successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete lead' });
    }
});

export default router;