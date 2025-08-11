// ================================
// USER TYPES
// ================================

export interface User {
    id: string;
    email: string;
    full_name: string;
    company_name?: string;
    avatar_url?: string;
    subscription_plan: 'free' | 'starter' | 'pro' | 'enterprise';
    leads_quota: number;
    leads_used: number;
    created_at: string;
    updated_at: string;
}

export interface UserProfile extends User {
    phone?: string;
    job_title?: string;
    company_size?: 'startup' | 'small' | 'medium' | 'large' | 'enterprise';
    industry?: string;
    timezone?: string;
    language?: string;
    last_login_at?: string;
    email_verified: boolean;
    onboarding_completed: boolean;
    notification_preferences: NotificationPreferences;
}

export interface UserStats {
    total_leads: number;
    leads_this_month: number;
    leads_this_week: number;
    leads_today: number;
    conversion_rate: number;
    avg_lead_score: number;
    most_successful_source: string;
    recent_activity_count: number;
}

export interface UserActivity {
    id: string;
    user_id: string;
    activity_type: 'login' | 'lead_generated' | 'lead_updated' | 'export_created' | 'profile_updated';
    description: string;
    metadata?: Record<string, any>;
    ip_address: string;
    user_agent: string;
    created_at: string;
}

export interface UserPreferences {
    dashboard: {
        default_view: 'grid' | 'list';
        items_per_page: number;
        auto_refresh: boolean;
        show_tooltips: boolean;
    };
    leads: {
        default_sort: 'created_at' | 'updated_at' | 'name' | 'lead_score';
        default_order: 'asc' | 'desc';
        default_filters: Record<string, any>;
        quick_actions: string[];
    };
    notifications: NotificationPreferences;
    privacy: {
        profile_visibility: 'public' | 'private';
        activity_tracking: boolean;
        analytics_sharing: boolean;
    };
}

export interface UserSession {
    id: string;
    user_id: string;
    token: string;
    refresh_token: string;
    expires_at: string;
    last_accessed_at: string;
    ip_address: string;
    user_agent: string;
    is_active: boolean;
    created_at: string;
}

export interface UserQuota {
    leads: {
        total: number;
        used: number;
        remaining: number;
        percentage_used: number;
        resets_at: string;
    };
    api_calls: {
        total: number;
        used: number;
        remaining: number;
        percentage_used: number;
        resets_at: string;
    };
    exports: {
        total: number;
        used: number;
        remaining: number;
        percentage_used: number;
        resets_at: string;
    };
}

export interface UserOnboarding {
    user_id: string;
    current_step: number;
    total_steps: number;
    completed_steps: string[];
    skipped_steps: string[];
    is_completed: boolean;
    started_at: string;
    completed_at?: string;
}

// ================================
// USER REQUEST/RESPONSE TYPES
// ================================

export interface UpdateUserProfileRequest {
    full_name?: string;
    company_name?: string;
    phone?: string;
    job_title?: string;
    company_size?: 'startup' | 'small' | 'medium' | 'large' | 'enterprise';
    industry?: string;
    timezone?: string;
    language?: string;
}

export interface ChangePasswordRequest {
    current_password: string;
    new_password: string;
    confirm_password: string;
}

export interface UpdatePreferencesRequest {
    dashboard?: UserPreferences['dashboard'];
    leads?: UserPreferences['leads'];
    notifications?: NotificationPreferences;
    privacy?: UserPreferences['privacy'];
}

export interface UserAnalytics {
    user_id: string;
    period: 'day' | 'week' | 'month' | 'year';
    metrics: {
        leads_generated: number;
        api_calls_made: number;
        exports_created: number;
        login_count: number;
        active_time: number; // in minutes
    };
    trends: {
        leads_generated: Array<{ date: string; count: number }>;
        api_usage: Array<{ date: string; count: number }>;
        activity_pattern: Array<{ hour: number; activity_count: number }>;
    };
    top_actions: Array<{
        action: string;
        count: number;
        percentage: number;
    }>;
}

// ================================
// TEAM RELATED USER TYPES
// ================================

export interface TeamUser extends User {
    team_role: 'owner' | 'admin' | 'member' | 'viewer';
    permissions: string[];
    invited_by?: string;
    joined_at: string;
    last_active_at?: string;
}

export interface UserInvitation {
    id: string;
    email: string;
    team_id: string;
    role: 'admin' | 'member' | 'viewer';
    invited_by: string;
    token: string;
    expires_at: string;
    accepted_at?: string;
    created_at: string;
}

// ================================
// USER SECURITY TYPES
// ================================

export interface UserSecuritySettings {
    two_factor_enabled: boolean;
    backup_codes_generated: boolean;
    login_notifications: boolean;
    suspicious_activity_alerts: boolean;
    password_last_changed: string;
    recent_logins: Array<{
        ip_address: string;
        location?: string;
        user_agent: string;
        timestamp: string;
        success: boolean;
    }>;
}

export interface TwoFactorSetup {
    secret: string;
    qr_code: string;
    backup_codes: string[];
}

export interface TwoFactorVerification {
    token: string;
    backup_code?: string;
}

// ================================
// USER NOTIFICATION TYPES
// ================================

export interface NotificationPreferences {
    email_notifications: {
        lead_generation_completed: boolean;
        quota_warnings: boolean;
        weekly_summary: boolean;
        new_features: boolean;
        security_alerts: boolean;
        team_invitations: boolean;
        payment_updates: boolean;
    };
    push_notifications: {
        lead_generation_completed: boolean;
        quota_warnings: boolean;
        security_alerts: boolean;
    };
    in_app_notifications: {
        lead_updates: boolean;
        system_announcements: boolean;
        feature_tips: boolean;
    };
}

// ================================
// USER SUBSCRIPTION TYPES
// ================================

export interface UserSubscription {
    id: string;
    user_id: string;
    plan_id: string;
    status: 'active' | 'cancelled' | 'expired' | 'past_due' | 'trialing';
    current_period_start: string;
    current_period_end: string;
    trial_start?: string;
    trial_end?: string;
    cancel_at_period_end: boolean;
    cancelled_at?: string;
    created_at: string;
    updated_at: string;
}

export interface UserBilling {
    subscription: UserSubscription;
    payment_method?: {
        type: 'card' | 'bank' | 'paypal';
        last_four: string;
        brand: string;
        expires_month: number;
        expires_year: number;
    };
    billing_address?: {
        name: string;
        line1: string;
        line2?: string;
        city: string;
        state: string;
        postal_code: string;
        country: string;
    };
    next_invoice?: {
        amount: number;
        currency: string;
        date: string;
    };
    usage_alerts: {
        leads_warning_threshold: number;
        api_calls_warning_threshold: number;
        enabled: boolean;
    };
}

// ================================
// USER EXPORT TYPES
// ================================

export interface UserDataExport {
    id: string;
    user_id: string;
    export_type: 'full_data' | 'leads_only' | 'analytics_only' | 'profile_only';
    status: 'pending' | 'processing' | 'completed' | 'failed';
    file_url?: string;
    file_size?: number;
    expires_at?: string;
    requested_at: string;
    completed_at?: string;
    error_message?: string;
}

// ================================
// USER DELETION TYPES
// ================================

export interface UserDeletionRequest {
    user_id: string;
    reason?: string;
    feedback?: string;
    delete_data: boolean;
    export_data_before_deletion: boolean;
    scheduled_deletion_date?: string;
}

export interface UserDeletionStatus {
    user_id: string;
    status: 'requested' | 'scheduled' | 'processing' | 'completed' | 'cancelled';
    scheduled_date?: string;
    grace_period_ends?: string;
    data_export_url?: string;
    can_cancel: boolean;
}

// ================================
// USER UTILITY TYPES
// ================================

export type UserRole = 'user' | 'admin' | 'super_admin';
export type UserStatus = 'active' | 'inactive' | 'suspended' | 'deleted';
export type PlanType = 'free' | 'starter' | 'pro' | 'enterprise';

export interface UserFilters {
    search?: string;
    status?: UserStatus[];
    subscription_plan?: PlanType[];
    created_from?: string;
    created_to?: string;
    last_login_from?: string;
    last_login_to?: string;
    has_generated_leads?: boolean;
    quota_usage_min?: number;
    quota_usage_max?: number;
}