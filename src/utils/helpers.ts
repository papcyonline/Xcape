import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

// ================================
// STRING UTILITIES
// ================================

export const stringHelpers = {
    // Generate random string
    generateRandomString: (length: number = 32): string => {
        return crypto.randomBytes(length).toString('hex');
    },

    // Generate UUID
    generateUUID: (): string => {
        return uuidv4();
    },

    // Slugify string
    slugify: (text: string): string => {
        return text
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '') // Remove special characters
            .replace(/[\s_-]+/g, '-') // Replace spaces and underscores with hyphens
            .replace(/^-+|-+$/g, ''); // Remove leading/trailing hyphens
    },

    // Capitalize first letter
    capitalize: (text: string): string => {
        return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
    },

    // Convert to title case
    toTitleCase: (text: string): string => {
        return text.replace(/\w\S*/g, (txt) => 
            txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
        );
    },

    // Truncate string
    truncate: (text: string, length: number = 100, suffix: string = '...'): string => {
        if (text.length <= length) return text;
        return text.substring(0, length) + suffix;
    },

    // Clean and validate email
    cleanEmail: (email: string): string => {
        return email.toLowerCase().trim();
    },

    // Extract domain from email
    extractDomain: (email: string): string => {
        return email.split('@')[1] || '';
    },

    // Generate initials
    generateInitials: (name: string): string => {
        return name
            .split(' ')
            .map(word => word.charAt(0).toUpperCase())
            .slice(0, 2)
            .join('');
    },

    // Remove HTML tags
    stripHtml: (html: string): string => {
        return html.replace(/<[^>]*>/g, '');
    },

    // Escape HTML
    escapeHtml: (text: string): string => {
        const map: { [key: string]: string } = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        };
        return text.replace(/[&<>"']/g, (m) => map[m]);
    }
};

// ================================
// VALIDATION UTILITIES
// ================================

export const validationHelpers = {
    // Email validation
    isValidEmail: (email: string): boolean => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    },

    // Phone validation
    isValidPhone: (phone: string): boolean => {
        const phoneRegex = /^\+?[\d\s\-\(\)]{10,}$/;
        return phoneRegex.test(phone);
    },

    // URL validation
    isValidUrl: (url: string): boolean => {
        try {
            new URL(url);
            return true;
        } catch {
            return false;
        }
    },

    // UUID validation
    isValidUUID: (uuid: string): boolean => {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        return uuidRegex.test(uuid);
    },

    // Password strength validation
    checkPasswordStrength: (password: string): {
        score: number;
        feedback: string[];
        isStrong: boolean;
    } => {
        const feedback: string[] = [];
        let score = 0;

        if (password.length >= 8) score += 1;
        else feedback.push('Password should be at least 8 characters long');

        if (/[a-z]/.test(password)) score += 1;
        else feedback.push('Password should contain lowercase letters');

        if (/[A-Z]/.test(password)) score += 1;
        else feedback.push('Password should contain uppercase letters');

        if (/\d/.test(password)) score += 1;
        else feedback.push('Password should contain numbers');

        if (/[^a-zA-Z\d]/.test(password)) score += 1;
        else feedback.push('Password should contain special characters');

        return {
            score,
            feedback,
            isStrong: score >= 4
        };
    },

    // Business email validation (exclude common personal domains)
    isBusinessEmail: (email: string): boolean => {
        const personalDomains = [
            'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
            'aol.com', 'icloud.com', 'live.com', 'msn.com'
        ];
        const domain = stringHelpers.extractDomain(email);
        return !personalDomains.includes(domain.toLowerCase());
    },

    // LinkedIn URL validation
    isValidLinkedInUrl: (url: string): boolean => {
        const linkedinRegex = /^https?:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9-]+\/?$/;
        return linkedinRegex.test(url);
    }
};

// ================================
// DATE UTILITIES
// ================================

export const dateHelpers = {
    // Format date to ISO string
    toISOString: (date: Date | string): string => {
        return new Date(date).toISOString();
    },

    // Format date for display
    formatDate: (date: Date | string, format: 'short' | 'medium' | 'long' = 'medium'): string => {
        const d = new Date(date);
        
        switch (format) {
            case 'short':
                return d.toLocaleDateString();
            case 'long':
                return d.toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                });
            default:
                return d.toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                });
        }
    },

    // Get time ago
    timeAgo: (date: Date | string): string => {
        const now = new Date();
        const past = new Date(date);
        const diffInSeconds = Math.floor((now.getTime() - past.getTime()) / 1000);

        if (diffInSeconds < 60) return 'just now';
        if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} minutes ago`;
        if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hours ago`;
        if (diffInSeconds < 2592000) return `${Math.floor(diffInSeconds / 86400)} days ago`;
        if (diffInSeconds < 31536000) return `${Math.floor(diffInSeconds / 2592000)} months ago`;
        return `${Math.floor(diffInSeconds / 31536000)} years ago`;
    },

    // Add days to date
    addDays: (date: Date | string, days: number): Date => {
        const result = new Date(date);
        result.setDate(result.getDate() + days);
        return result;
    },

    // Check if date is today
    isToday: (date: Date | string): boolean => {
        const today = new Date();
        const checkDate = new Date(date);
        return today.toDateString() === checkDate.toDateString();
    },

    // Check if date is this week
    isThisWeek: (date: Date | string): boolean => {
        const now = new Date();
        const checkDate = new Date(date);
        const startOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
        const endOfWeek = new Date(now.setDate(now.getDate() - now.getDay() + 6));
        return checkDate >= startOfWeek && checkDate <= endOfWeek;
    }
};

// ================================
// ARRAY UTILITIES
// ================================

export const arrayHelpers = {
    // Remove duplicates
    unique: <T>(array: T[]): T[] => {
        return [...new Set(array)];
    },

    // Chunk array into smaller arrays
    chunk: <T>(array: T[], size: number): T[][] => {
        const chunks: T[][] = [];
        for (let i = 0; i < array.length; i += size) {
            chunks.push(array.slice(i, i + size));
        }
        return chunks;
    },

    // Shuffle array
    shuffle: <T>(array: T[]): T[] => {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    },

    // Group array by key
    groupBy: <T, K extends keyof T>(array: T[], key: K): Record<string, T[]> => {
        return array.reduce((groups, item) => {
            const group = String(item[key]);
            if (!groups[group]) groups[group] = [];
            groups[group].push(item);
            return groups;
        }, {} as Record<string, T[]>);
    },

    // Sort array by multiple keys
    sortBy: <T>(array: T[], ...keys: (keyof T)[]): T[] => {
        return array.sort((a, b) => {
            for (const key of keys) {
                if (a[key] < b[key]) return -1;
                if (a[key] > b[key]) return 1;
            }
            return 0;
        });
    },

    // Find items with matching properties
    findByProperty: <T, K extends keyof T>(array: T[], key: K, value: T[K]): T[] => {
        return array.filter(item => item[key] === value);
    }
};

// ================================
// OBJECT UTILITIES
// ================================

export const objectHelpers = {
    // Deep clone object
    deepClone: <T>(obj: T): T => {
        return JSON.parse(JSON.stringify(obj));
    },

    // Check if object is empty
    isEmpty: (obj: object): boolean => {
        return Object.keys(obj).length === 0;
    },

    // Pick specific keys from object
    pick: <T, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> => {
        const result = {} as Pick<T, K>;
        keys.forEach(key => {
            if (key in obj) result[key] = obj[key];
        });
        return result;
    },

    // Omit specific keys from object
    omit: <T, K extends keyof T>(obj: T, keys: K[]): Omit<T, K> => {
        const result = { ...obj };
        keys.forEach(key => delete result[key]);
        return result;
    },

    // Flatten nested object
    flatten: (obj: any, prefix: string = ''): Record<string, any> => {
        const flattened: Record<string, any> = {};
        
        Object.keys(obj).forEach(key => {
            const value = obj[key];
            const newKey = prefix ? `${prefix}.${key}` : key;
            
            if (value && typeof value === 'object' && !Array.isArray(value)) {
                Object.assign(flattened, objectHelpers.flatten(value, newKey));
            } else {
                flattened[newKey] = value;
            }
        });
        
        return flattened;
    },

    // Get nested property safely
    getNestedProperty: (obj: any, path: string): any => {
        return path.split('.').reduce((current, key) => current?.[key], obj);
    },

    // Set nested property
    setNestedProperty: (obj: any, path: string, value: any): void => {
        const keys = path.split('.');
        const lastKey = keys.pop()!;
        const target = keys.reduce((current, key) => {
            if (!current[key]) current[key] = {};
            return current[key];
        }, obj);
        target[lastKey] = value;
    }
};

// ================================
// CRYPTO UTILITIES
// ================================

export const cryptoHelpers = {
    // Generate hash
    generateHash: (data: string, algorithm: string = 'sha256'): string => {
        return crypto.createHash(algorithm).update(data).digest('hex');
    },

    // Generate secure random token
    generateToken: (length: number = 32): string => {
        return crypto.randomBytes(length).toString('hex');
    },

    // Create HMAC signature
    createSignature: (data: string, secret: string, algorithm: string = 'sha256'): string => {
        return crypto.createHmac(algorithm, secret).update(data).digest('hex');
    },

    // Verify HMAC signature
    verifySignature: (data: string, signature: string, secret: string, algorithm: string = 'sha256'): boolean => {
        const expectedSignature = cryptoHelpers.createSignature(data, secret, algorithm);
        return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
    }
};

// ================================
// ASYNC UTILITIES
// ================================

export const asyncHelpers = {
    // Sleep function
    sleep: (ms: number): Promise<void> => {
        return new Promise(resolve => setTimeout(resolve, ms));
    },

    // Retry function with exponential backoff
    retry: async <T>(
        fn: () => Promise<T>,
        maxAttempts: number = 3,
        baseDelay: number = 1000
    ): Promise<T> => {
        let lastError: Error;
        
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return await fn();
            } catch (error) {
                lastError = error as Error;
                
                if (attempt === maxAttempts) {
                    throw lastError;
                }
                
                const delay = baseDelay * Math.pow(2, attempt - 1);
                await asyncHelpers.sleep(delay);
            }
        }
        
        throw lastError!;
    },

    // Timeout wrapper
    withTimeout: <T>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
        return Promise.race([
            promise,
            new Promise<never>((_, reject) => 
                setTimeout(() => reject(new Error('Operation timed out')), timeoutMs)
            )
        ]);
    },

    // Batch process array
    batchProcess: async <T, R>(
        items: T[],
        batchSize: number,
        processor: (batch: T[]) => Promise<R[]>
    ): Promise<R[]> => {
        const results: R[] = [];
        const batches = arrayHelpers.chunk(items, batchSize);
        
        for (const batch of batches) {
            const batchResults = await processor(batch);
            results.push(...batchResults);
        }
        
        return results;
    }
};

// ================================
// PAGINATION UTILITIES
// ================================

export const paginationHelpers = {
    // Calculate pagination metadata
    calculatePagination: (
        total: number,
        page: number = 1,
        limit: number = 10
    ) => {
        const totalPages = Math.ceil(total / limit);
        const offset = (page - 1) * limit;
        const hasNext = page < totalPages;
        const hasPrev = page > 1;
        
        return {
            total,
            page,
            limit,
            totalPages,
            offset,
            hasNext,
            hasPrev,
            nextPage: hasNext ? page + 1 : null,
            prevPage: hasPrev ? page - 1 : null
        };
    },

    // Create pagination response
    createPaginatedResponse: <T>(
        data: T[],
        total: number,
        page: number = 1,
        limit: number = 10
    ) => {
        const pagination = paginationHelpers.calculatePagination(total, page, limit);
        
        return {
            data,
            pagination
        };
    }
};