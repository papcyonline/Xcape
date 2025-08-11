import { Request, Response, NextFunction } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import { ValidationError } from './errorHandler';

// Handle validation results
export const handleValidationErrors = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    const errors = validationResult(req);
    
    if (!errors.isEmpty()) {
        const errorMessages = errors.array().map(error => ({
            field: error.type === 'field' ? error.path : 'unknown',
            message: error.msg,
            value: error.type === 'field' ? error.value : undefined
        }));

        const message = errorMessages.map(err => `${err.field}: ${err.message}`).join(', ');
        throw new ValidationError(message);
    }

    next();
};

// Common validation rules
export const validationRules = {
    // Email validation
    email: body('email')
        .isEmail()
        .normalizeEmail()
        .withMessage('Please provide a valid email address'),

    // Password validation
    password: body('password')
        .isLength({ min: 8 })
        .withMessage('Password must be at least 8 characters long')
        .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
        .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),

    // Name validation
    name: body('name')
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage('Name must be between 2 and 100 characters')
        .matches(/^[a-zA-Z\s'-]+$/)
        .withMessage('Name can only contain letters, spaces, hyphens, and apostrophes'),

    // Company name validation
    companyName: body('company_name')
        .optional()
        .trim()
        .isLength({ min: 2, max: 200 })
        .withMessage('Company name must be between 2 and 200 characters'),

    // UUID validation
    uuid: (field: string) => param(field)
        .isUUID()
        .withMessage(`${field} must be a valid UUID`),

    // Lead generation parameters
    audience: body('audience')
        .trim()
        .isLength({ min: 5, max: 500 })
        .withMessage('Audience description must be between 5 and 500 characters'),

    categories: body('categories')
        .isArray({ min: 1, max: 10 })
        .withMessage('Categories must be an array with 1-10 items')
        .custom((categories) => {
            if (!categories.every((cat: any) => typeof cat === 'string' && cat.trim().length > 0)) {
                throw new Error('All categories must be non-empty strings');
            }
            return true;
        }),

    keywords: body('keywords')
        .isArray({ min: 1, max: 20 })
        .withMessage('Keywords must be an array with 1-20 items')
        .custom((keywords) => {
            if (!keywords.every((keyword: any) => typeof keyword === 'string' && keyword.trim().length > 0)) {
                throw new Error('All keywords must be non-empty strings');
            }
            return true;
        }),

    niche: body('niche')
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage('Niche must be between 2 and 100 characters'),

    location: body('location')
        .trim()
        .isLength({ min: 2, max: 200 })
        .withMessage('Location must be between 2 and 200 characters'),

    businessType: body('business_type')
        .optional()
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage('Business type must be between 2 and 100 characters'),

    requestedCount: body('requested_count')
        .optional()
        .isInt({ min: 1, max: 1000 })
        .withMessage('Requested count must be between 1 and 1000'),

    // Lead data validation
    leadName: body('name')
        .trim()
        .isLength({ min: 2, max: 255 })
        .withMessage('Lead name must be between 2 and 255 characters'),

    leadEmail: body('email')
        .optional()
        .isEmail()
        .normalizeEmail()
        .withMessage('Please provide a valid email address'),

    leadPhone: body('phone')
        .optional()
        .matches(/^\+?[\d\s\-\(\)]+$/)
        .withMessage('Please provide a valid phone number'),

    leadWebsite: body('website')
        .optional()
        .isURL()
        .withMessage('Please provide a valid website URL'),

    leadLinkedIn: body('linkedin_url')
        .optional()
        .isURL()
        .withMessage('Please provide a valid LinkedIn URL')
        .custom((url) => {
            if (url && !url.includes('linkedin.com')) {
                throw new Error('LinkedIn URL must be from linkedin.com');
            }
            return true;
        }),

    contactStatus: body('contact_status')
        .optional()
        .isIn(['not_contacted', 'contacted', 'responded', 'qualified', 'converted', 'unqualified'])
        .withMessage('Invalid contact status'),

    leadScore: body('lead_score')
        .optional()
        .isInt({ min: 0, max: 100 })
        .withMessage('Lead score must be between 0 and 100'),

    // Tag validation
    tagName: body('name')
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('Tag name must be between 1 and 100 characters'),

    tagColor: body('color')
        .optional()
        .matches(/^#[0-9A-F]{6}$/i)
        .withMessage('Color must be a valid hex color code'),

    // Query parameters
    page: query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),

    limit: query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),

    search: query('search')
        .optional()
        .trim()
        .isLength({ min: 1, max: 200 })
        .withMessage('Search query must be between 1 and 200 characters'),

    sortBy: query('sort_by')
        .optional()
        .isIn(['created_at', 'updated_at', 'name', 'company_name', 'lead_score'])
        .withMessage('Invalid sort field'),

    sortOrder: query('sort_order')
        .optional()
        .isIn(['asc', 'desc'])
        .withMessage('Sort order must be asc or desc'),

    status: query('status')
        .optional()
        .isIn(['not_contacted', 'contacted', 'responded', 'qualified', 'converted', 'unqualified'])
        .withMessage('Invalid status filter'),

    industry: query('industry')
        .optional()
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('Industry filter must be between 1 and 100 characters'),

    // Date range validation
    dateFrom: query('date_from')
        .optional()
        .isISO8601()
        .withMessage('Date from must be a valid ISO 8601 date'),

    dateTo: query('date_to')
        .optional()
        .isISO8601()
        .withMessage('Date to must be a valid ISO 8601 date')
        .custom((dateTo, { req }) => {
            if (dateTo && req.query?.date_from) {
                const from = new Date(req.query.date_from as string);
                const to = new Date(dateTo);
                if (to <= from) {
                    throw new Error('Date to must be after date from');
                }
            }
            return true;
        })
};

// Validation rule sets for different endpoints
export const validationSets = {
    // Authentication
    register: [
        validationRules.email,
        validationRules.password,
        validationRules.name,
        validationRules.companyName,
        handleValidationErrors
    ],

    login: [
        validationRules.email,
        body('password').notEmpty().withMessage('Password is required'),
        handleValidationErrors
    ],

    // Lead generation
    generateLeads: [
        validationRules.audience,
        validationRules.categories,
        validationRules.keywords,
        validationRules.niche,
        validationRules.location,
        validationRules.businessType,
        validationRules.requestedCount,
        handleValidationErrors
    ],

    // Lead management
    createLead: [
        validationRules.leadName,
        validationRules.leadEmail,
        validationRules.leadPhone,
        validationRules.leadWebsite,
        validationRules.leadLinkedIn,
        handleValidationErrors
    ],

    updateLead: [
        validationRules.uuid('id'),
        validationRules.leadName,
        validationRules.leadEmail,
        validationRules.leadPhone,
        validationRules.leadWebsite,
        validationRules.leadLinkedIn,
        validationRules.contactStatus,
        validationRules.leadScore,
        handleValidationErrors
    ],

    updateLeadStatus: [
        validationRules.uuid('id'),
        validationRules.contactStatus,
        body('notes').optional().trim().isLength({ max: 1000 }).withMessage('Notes must be less than 1000 characters'),
        handleValidationErrors
    ],

    // Tag management
    createTag: [
        validationRules.tagName,
        validationRules.tagColor,
        handleValidationErrors
    ],

    // Query validation
    getLeads: [
        validationRules.page,
        validationRules.limit,
        validationRules.search,
        validationRules.sortBy,
        validationRules.sortOrder,
        validationRules.status,
        validationRules.industry,
        validationRules.dateFrom,
        validationRules.dateTo,
        handleValidationErrors
    ],

    // ID validation
    validateId: [
        validationRules.uuid('id'),
        handleValidationErrors
    ]
};

// Custom validation middleware for specific business logic
export const customValidations = {
    // Check if user can generate more leads
    checkLeadQuota: (req: Request, res: Response, next: NextFunction) => {
        const user = req.user;
        const requestedCount = parseInt(req.body.requested_count) || 10;

        if (!user) {
            throw new ValidationError('User not authenticated');
        }

        const remaining = (user.leads_quota || 0) - (user.leads_used || 0);
        if (remaining < requestedCount) {
            throw new ValidationError(
                `Insufficient quota. Requested: ${requestedCount}, Available: ${remaining}`
            );
        }

        next();
    },

    // Validate lead ownership
    validateLeadOwnership: async (req: Request, res: Response, next: NextFunction) => {
        // This would typically query the database to check if the lead belongs to the user
        // Implementation depends on your database setup
        next();
    },

    // Validate file upload
    validateFileUpload: (req: Request, res: Response, next: NextFunction) => {
        if (!req.file) {
            throw new ValidationError('File is required');
        }

        const allowedTypes = ['text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
        if (!allowedTypes.includes(req.file.mimetype)) {
            throw new ValidationError('Invalid file type. Only CSV and Excel files are allowed');
        }

        const maxSize = 10 * 1024 * 1024; // 10MB
        if (req.file.size > maxSize) {
            throw new ValidationError('File size too large. Maximum size is 10MB');
        }

        next();
    }
};