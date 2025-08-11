
// src/types/lead.ts

export interface Lead {
    id: string;
    user_id: string;
    request_id?: string;
    
    // Basic Information
    name: string;
    company_name?: string;
    job_title?: string;
    
    // Contact Information
    email?: string;
    phone?: string;
    website?: string;
    linkedin_url?: string;
    
    // Location
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    
    // Business Details
    industry?: string;
    company_size?: 'startup' | 'small' | 'medium' | 'large' | 'enterprise';
    annual_revenue?: string;
    
    // Lead Intelligence
    pain_points: string[];
    business_needs: string[];
    buying_signals: string[];
    lead_score: number; // 0-100
    
    // Source & Attribution
    source: string; // 'apify', 'serper', 'manual', etc.
    source_url?: string;
    source_data?: Record<string, any>; // Raw data from APIs
    
    // Status & Tracking
    contact_status: ContactStatus;
    contact_attempted_at?: string;
    last_contacted_at?: string;
    notes?: string;
    
    // Quality Scores
    email_verified: boolean;
    phone_verified: boolean;
    data_quality_score: number; // 0-100
    
    // Tags
    tags?: Tag[];
    
    // Timestamps
    created_at: string;
    updated_at: string;
}

export type ContactStatus = 
    | 'not_contacted' 
    | 'contacted' 
    | 'responded' 
    | 'qualified' 
    | 'converted' 
    | 'unqualified';

export interface Tag {
    id: string;
    name: string;
    color: string;
    user_id: string;
    created_at: string;
}

export interface LeadActivity {
    id: string;
    lead_id: string;
    user_id: string;
    activity_type: ActivityType;
    description: string;
    metadata?: Record<string, any>;
    created_at: string;
}

export type ActivityType = 
    | 'generated' 
    | 'contacted' 
    | 'updated' 
    | 'tagged' 
    | 'note_added' 
    | 'status_changed'
    | 'email_sent'
    | 'email_opened'
    | 'email_clicked'
    | 'call_made'
    | 'meeting_scheduled';

// ================================
// LEAD CREATION & UPDATE TYPES
// ================================

export interface CreateLeadRequest {
    name: string;
    company_name?: string;
    job_title?: string;
    email?: string;
    phone?: string;
    website?: string;
    linkedin_url?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    industry?: string;
    company_size?: 'startup' | 'small' | 'medium' | 'large' | 'enterprise';
    annual_revenue?: string;
    pain_points?: string[];
    business_needs?: string[];
    buying_signals?: string[];
    lead_score?: number;
    source: string;
    source_url?: string;
    notes?: string;
    tags?: string[]; // Tag IDs or names
}

export interface UpdateLeadRequest {
    name?: string;
    company_name?: string;
    job_title?: string;
    email?: string;
    phone?: string;
    website?: string;
    linkedin_url?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    industry?: string;
    company_size?: 'startup' | 'small' | 'medium' | 'large' | 'enterprise';
    annual_revenue?: string;
    pain_points?: string[];
    business_needs?: string[];
    buying_signals?: string[];
    lead_score?: number;
    contact_status?: ContactStatus;
    notes?: string;
    tags?: string[]; // Tag IDs or names
}

export interface UpdateLeadStatusRequest {
    contact_status: ContactStatus;
    notes?: string;
    contacted_at?: string;
}

// ================================
// LEAD ENRICHMENT TYPES
// ================================

export interface LeadEnrichmentRequest {
    lead_id: string;
    enrich_contact_info: boolean;
    enrich_company_data: boolean;
    enrich_social_profiles: boolean;
    enrich_business_intelligence: boolean;
}

export interface LeadEnrichmentResponse {
    lead_id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    enriched_data?: {
        contact_info?: {
            email?: string;
            phone?: string;
            verified_email?: boolean;
            verified_phone?: boolean;
        };
        company_data?: {
            company_size?: string;
            annual_revenue?: string;
            industry?: string;
            founded_year?: number;
            employee_count?: number;
            technologies?: string[];
        };
        social_profiles?: {
            linkedin_url?: string;
            twitter_url?: string;
            facebook_url?: string;
        };
        business_intelligence?: {
            pain_points?: string[];
            business_needs?: string[];
            buying_signals?: string[];
            decision_makers?: string[];
            budget_range?: string;
            buying_timeline?: string;
        };
    };
    confidence_score: number; // 0-100
    sources_used: string[];
    credits_consumed: number;
    enriched_at: string;
}

// ================================
// LEAD IMPORT/EXPORT TYPES
// ================================

export interface LeadImportRequest {
    file_type: 'csv' | 'xlsx' | 'json';
    file_data: string; // Base64 encoded file
    mapping: {
        [csvColumn: string]: keyof Lead;
    };
    options: {
        skip_duplicates: boolean;
        update_existing: boolean;
        auto_tag?: string;
        default_source?: string;
    };
}

export interface LeadImportResponse {
    import_id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    total_rows: number;
    processed_rows: number;
    successful_imports: number;
    failed_imports: number;
    errors?: Array<{
        row: number;
        field?: string;
        error: string;
    }>;
    created_leads?: string[]; // Lead IDs
    updated_leads?: string[]; // Lead IDs
    started_at: string;
    completed_at?: string;
}

export interface LeadExportRequest {
    format: 'csv' | 'xlsx' | 'json';
    lead_ids?: string[];
    filters?: LeadFilters;
    include_fields?: (keyof Lead)[];
    include_tags: boolean;
    include_activities: boolean;
}

// ================================
// LEAD FILTERING & SEARCH TYPES
// ================================

export interface LeadFilters {
    search?: string;
    contact_status?: ContactStatus[];
    industry?: string[];
    company_size?: string[];
    source?: string[];
    tags?: string[];
    lead_score_min?: number;
    lead_score_max?: number;
    data_quality_min?: number;
    has_email?: boolean;
    has_phone?: boolean;
    has_website?: boolean;
    email_verified?: boolean;
    phone_verified?: boolean;
    created_from?: string;
    created_to?: string;
    updated_from?: string;
    updated_to?: string;
    contacted_from?: string;
    contacted_to?: string;
    location?: {
        country?: string[];
        state?: string[];
        city?: string[];
    };
}

export interface LeadSearchRequest {
    query?: string;
    filters?: LeadFilters;
    sort?: {
        field: keyof Lead;
        order: 'asc' | 'desc';
    };
    pagination: {
        page: number;
        limit: number;
    };
    include_tags?: boolean;
    include_activities?: boolean;
}

// ================================
// LEAD ANALYTICS TYPES
// ================================

export interface LeadAnalytics {
    total_leads: number;
    new_leads_this_period: number;
    conversion_metrics: {
        contact_rate: number;
        response_rate: number;
        qualification_rate: number;
        conversion_rate: number;
    };
    lead_score_distribution: {
        high: number; // 80-100
        medium: number; // 40-79
        low: number; // 0-39
    };
    status_distribution: {
        [K in ContactStatus]: number;
    };
    source_performance: Array<{
        source: string;
        count: number;
        avg_score: number;
        conversion_rate: number;
    }>;
    industry_breakdown: Array<{
        industry: string;
        count: number;
        percentage: number;
        avg_score: number;
    }>;
    geographic_distribution: Array<{
        country: string;
        count: number;
        percentage: number;
    }>;
    quality_metrics: {
        avg_data_quality_score: number;
        email_verification_rate: number;
        phone_verification_rate: number;
        complete_profiles_percentage: number;
    };
    trends: {
        daily_generation: Array<{
            date: string;
            count: number;
            avg_score: number;
        }>;
        status_changes: Array<{
            date: string;
            status: ContactStatus;
            count: number;
        }>;
    };
}

// ================================
// LEAD SCORING TYPES
// ================================

export interface LeadScoringCriteria {
    contact_completeness: {
        has_email: number;
        has_phone: number;
        has_website: number;
        has_linkedin: number;
        email_verified: number;
        phone_verified: number;
    };
    company_data: {
        has_company_name: number;
        has_industry: number;
        has_company_size: number;
        has_revenue: number;
        company_size_weights: {
            startup: number;
            small: number;
            medium: number;
            large: number;
            enterprise: number;
        };
    };
    business_intelligence: {
        has_pain_points: number;
        has_business_needs: number;
        has_buying_signals: number;
        pain_points_count_multiplier: number;
        buying_signals_multiplier: number;
    };
    source_quality: {
        [source: string]: number;
    };
    geographic_factors: {
        target_countries: string[];
        country_weights: {
            [country: string]: number;
        };
    };
}

export interface LeadScoringResult {
    lead_id: string;
    old_score: number;
    new_score: number;
    score_breakdown: {
        contact_completeness: number;
        company_data: number;
        business_intelligence: number;
        source_quality: number;
        geographic_factors: number;
    };
    updated_at: string;
}