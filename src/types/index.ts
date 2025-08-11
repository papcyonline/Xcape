// src/types/index.ts
export interface User {
    id: string;
    email: string;
    full_name?: string;
    company_name?: string;
    subscription_plan: string;
    leads_quota: number;
    leads_used: number;
    created_at: string;
    updated_at: string;
}

export interface Lead {
    id: string;
    user_id: string;
    request_id?: string;
    name: string;
    company_name?: string;
    email?: string;
    phone?: string;
    website?: string;
    linkedin_url?: string;
    city?: string;
    country?: string;
    industry?: string;
    pain_points: string[];
    business_needs?: string[];
    buying_signals?: string[];
    lead_score: number;
    source: string;
    contact_status: string;
    notes?: string;
    company_size?: string;
    email_verified?: boolean;
    phone_verified?: boolean;
    data_quality_score?: number;
    created_at: string;
    updated_at: string;
}

// Lead generation parameters interface
export interface LeadGenerationParams {
    audience?: string;
    categories?: string[];
    keywords?: string[];
    niche?: string;
    location?: string;
    requested_count?: number;
}

export interface LeadGenerationRequest {
    id: string;
    user_id: string;
    audience: string;
    categories: string[];
    keywords: string[];
    niche: string;
    location: string;
    requested_count: number;
    generated_count: number;
    status: string;
    created_at: string;
}

export interface Tag {
    id: string;
    user_id: string;
    name: string;
    color: string;
    created_at: string;
}

export interface ApiResponse<T = any> {
    success: boolean;
    data?: T;
    message?: string;
    error?: string;
}

export interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

// Job-based lead generation interfaces
export interface LeadGenerationJob {
    id: string;
    user_id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    progress: number;
    message?: string;
    params: LeadGenerationParams;
    leads_count?: number;
    error_message?: string;
    created_at: string;
    updated_at: string;
    completed_at?: string;
}

export interface JobStatusResponse {
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
    progress: number;
    message?: string;
    job_id: string;
    leads_count?: number;
    error_message?: string;
}

export interface JobCreateResponse {
    job_id: string;
    status: 'pending';
    message: string;
}

export interface UserJobsResponse {
    job_id: string;
    status: 'pending' | 'in_progress' | 'completed' | 'failed';
    progress: number;
    message: string;
    leads_count?: number;
    created_at: string;
    completed_at?: string;
    params: {
        audience: string;
        niche: string;
        location: string;
        requested_count: number;
    };
}