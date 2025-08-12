// src/services/hunterService.ts
import axios from 'axios';

interface HunterEmailFinderResponse {
  data: {
    email: string | null;
    score: number;
    regexp: boolean;
    gibberish: boolean;
    disposable: boolean;
    webmail: boolean;
    mx_records: boolean;
    smtp_server: boolean;
    smtp_check: boolean;
    accept_all: boolean;
    block: boolean;
    sources: Array<{
      domain: string;
      uri: string;
      extracted_on: string;
      last_seen_on: string;
      still_on_page: boolean;
    }>;
  } | null;
  meta: {
    results: number;
    limit: number;
    offset: number;
    params: {
      domain: string;
      first_name?: string;
      last_name?: string;
      full_name?: string;
    };
  };
}

interface HunterDomainSearchResponse {
  data: {
    domain: string;
    disposable: boolean;
    webmail: boolean;
    accept_all: boolean;
    pattern: string;
    organization: string;
    country: string;
    state: string;
    emails: Array<{
      value: string;
      type: string;
      confidence: number;
      sources: Array<{
        domain: string;
        uri: string;
        extracted_on: string;
        last_seen_on: string;
        still_on_page: boolean;
      }>;
      first_name: string;
      last_name: string;
      position: string;
      seniority: string;
      department: string;
      linkedin: string;
      twitter: string;
      phone_number: string;
    }>;
  } | null;
  meta: {
    results: number;
    limit: number;
    offset: number;
    params: {
      domain: string;
      type?: string;
      limit?: number;
      offset?: number;
    };
  };
}

export class HunterService {
  private apiKey: string;
  private baseUrl = 'https://api.hunter.io/v2';

  constructor() {
    this.apiKey = process.env.HUNTER_API_KEY || '5847fe5b1c1ef456a44f4b82ce595ae96ee34f45';
  }

  /**
   * Find email for a specific person at a domain
   */
  async findEmail(domain: string, firstName?: string, lastName?: string, fullName?: string): Promise<string | null> {
    try {
      const params: any = {
        domain: this.cleanDomain(domain),
        api_key: this.apiKey
      };

      if (firstName && lastName) {
        params.first_name = firstName;
        params.last_name = lastName;
      } else if (fullName) {
        params.full_name = fullName;
      }

      console.log(`🔍 Hunter.io: Finding email for ${fullName || `${firstName} ${lastName}`} at ${domain}`);

      const response = await axios.get<HunterEmailFinderResponse>(`${this.baseUrl}/email-finder`, {
        params,
        timeout: 10000
      });

      if (response.data.data?.email && response.data.data.score > 50) {
        console.log(`✅ Hunter.io: Found email ${response.data.data.email} (score: ${response.data.data.score})`);
        return response.data.data.email;
      }

      console.log(`❌ Hunter.io: No email found for ${fullName || `${firstName} ${lastName}`} at ${domain}`);
      return null;

    } catch (error: any) {
      console.error(`❌ Hunter.io email finder error:`, error.response?.data || error.message);
      return null;
    }
  }

  /**
   * Search for emails from a domain (useful for finding any contact email)
   */
  async searchDomainEmails(domain: string, limit: number = 10): Promise<string[]> {
    try {
      const params = {
        domain: this.cleanDomain(domain),
        api_key: this.apiKey,
        limit: Math.min(limit, 100), // Hunter.io max is 100
        type: 'personal' // Focus on personal emails rather than generic ones
      };

      console.log(`🔍 Hunter.io: Searching emails for domain ${domain}`);

      const response = await axios.get<HunterDomainSearchResponse>(`${this.baseUrl}/domain-search`, {
        params,
        timeout: 15000
      });

      if (response.data.data?.emails) {
        // Filter and sort emails by confidence
        const emails = response.data.data.emails
          .filter(email => 
            email.confidence > 50 && 
            email.type === 'personal' && 
            !this.isGenericEmail(email.value)
          )
          .sort((a, b) => b.confidence - a.confidence)
          .map(email => email.value);

        console.log(`✅ Hunter.io: Found ${emails.length} quality emails for ${domain}`);
        return emails;
      }

      console.log(`❌ Hunter.io: No emails found for domain ${domain}`);
      return [];

    } catch (error: any) {
      console.error(`❌ Hunter.io domain search error:`, error.response?.data || error.message);
      return [];
    }
  }

  /**
   * Find the best contact email for a company
   */
  async findCompanyContactEmail(domain: string, companyName: string): Promise<string | null> {
    try {
      // Try to find common contact patterns first
      const contactPatterns = ['contact', 'info', 'hello', 'sales', 'support'];
      
      for (const pattern of contactPatterns) {
        const potentialEmail = `${pattern}@${this.cleanDomain(domain)}`;
        
        // We could verify this email, but for now let's try domain search
        const domainEmails = await this.searchDomainEmails(domain, 5);
        
        if (domainEmails.length > 0) {
          // Prefer emails that look like contact emails
          const contactEmail = domainEmails.find(email => 
            contactPatterns.some(pattern => email.toLowerCase().includes(pattern))
          );
          
          return contactEmail || domainEmails[0]; // Return best contact email or first one
        }
      }

      return null;
    } catch (error) {
      console.error('Error finding company contact email:', error);
      return null;
    }
  }

  /**
   * Verify if an email address is valid and deliverable
   */
  async verifyEmail(email: string): Promise<{ valid: boolean; score: number }> {
    try {
      const params = {
        email: email,
        api_key: this.apiKey
      };

      const response = await axios.get(`${this.baseUrl}/email-verifier`, {
        params,
        timeout: 10000
      });

      const data = response.data.data;
      const score = data?.score || 0;
      const valid = score > 70 && data?.result !== 'undeliverable';

      return { valid, score };

    } catch (error: any) {
      console.error('Hunter.io email verification error:', error.response?.data || error.message);
      return { valid: false, score: 0 };
    }
  }

  /**
   * Get account information and remaining API credits
   */
  async getAccountInfo(): Promise<{ requestsUsed: number; requestsLimit: number; remaining: number }> {
    try {
      const response = await axios.get(`${this.baseUrl}/account`, {
        params: { api_key: this.apiKey },
        timeout: 5000
      });

      const data = response.data.data;
      return {
        requestsUsed: data.requests.used_searches,
        requestsLimit: data.requests.searches,
        remaining: data.requests.searches - data.requests.used_searches
      };

    } catch (error) {
      console.error('Error getting Hunter.io account info:', error);
      return { requestsUsed: 0, requestsLimit: 0, remaining: 0 };
    }
  }

  /**
   * Clean domain URL to extract just the domain name
   */
  private cleanDomain(url: string): string {
    if (!url) return '';
    
    // Remove protocol
    let domain = url.replace(/^https?:\/\//, '');
    
    // Remove www.
    domain = domain.replace(/^www\./, '');
    
    // Remove path, query params, etc.
    domain = domain.split('/')[0];
    domain = domain.split('?')[0];
    domain = domain.split('#')[0];
    
    return domain.toLowerCase();
  }

  /**
   * Check if email is a generic/non-contact email
   */
  private isGenericEmail(email: string): boolean {
    const genericPatterns = [
      'noreply', 'no-reply', 'donotreply', 'do-not-reply',
      'admin', 'webmaster', 'postmaster', 'root',
      'newsletter', 'marketing', 'spam', 'abuse'
    ];

    const emailLower = email.toLowerCase();
    return genericPatterns.some(pattern => emailLower.includes(pattern));
  }

  /**
   * Extract first and last name from a full name string
   */
  extractNameParts(fullName: string): { firstName: string; lastName: string } {
    if (!fullName) return { firstName: '', lastName: '' };

    const nameParts = fullName.trim().split(' ').filter(part => part.length > 0);
    
    if (nameParts.length === 0) {
      return { firstName: '', lastName: '' };
    } else if (nameParts.length === 1) {
      return { firstName: nameParts[0], lastName: '' };
    } else {
      return { 
        firstName: nameParts[0], 
        lastName: nameParts[nameParts.length - 1] 
      };
    }
  }
}