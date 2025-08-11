// src/services/serperService.ts
import axios from 'axios';

interface SerperSearchParams {
    query: string;
    location?: string;
    num?: number;
    type?: 'search' | 'places';
}

interface SerperResult {
    title: string;
    link: string;
    snippet?: string;
    phone?: string;
    address?: string;
    website?: string;
    email?: string;
}

export class SerperService {
    private apiKey: string;
    private baseUrl = 'https://google.serper.dev';

    constructor() {
        this.apiKey = process.env.SERPER_API_KEY!;
        if (!this.apiKey) {
            throw new Error('SERPER_API_KEY is required');
        }
    }

    async searchBusinesses(params: SerperSearchParams): Promise<SerperResult[]> {
        try {
            console.log('🔍 Serper API call starting...');
            console.log('🔑 API Key exists:', !!this.apiKey);
            
            // Use the 'places' endpoint for business searches
            const searchQuery = params.location 
                ? `${params.query} in ${params.location}`
                : params.query;

            console.log('📍 Search query:', searchQuery);

            const response = await axios.post(
                `${this.baseUrl}/places`,  // Use places endpoint for businesses
                {
                    q: searchQuery,
                    num: params.num || 10,
                    gl: 'us',
                    hl: 'en'
                },
                {
                    headers: {
                        'X-API-KEY': this.apiKey,
                        'Content-Type': 'application/json'
                    }
                }
            );

            console.log('✅ Serper API response received');
            console.log('📊 Places found:', response.data.places?.length || 0);

            const results = this.transformPlacesResults(response.data);
            console.log('🔄 Transformed results:', results.length);
            
            return results;

        } catch (error: any) {
            console.error('❌ Serper service error:', error.response?.data || error.message);
            throw new Error(`Serper search failed: ${error.message}`);
        }
    }

    private transformPlacesResults(data: any): SerperResult[] {
        if (!data.places || !Array.isArray(data.places)) {
            console.log('⚠️ No places data in response');
            return [];
        }

        return data.places.map((place: any) => {
            console.log('🏢 Processing place:', place.title);
            
            return {
                title: place.title || place.name || 'Unknown Business',
                link: place.website || place.cid || '',
                address: place.address || '',
                phone: place.phoneNumber || place.phone || '',
                website: place.website || '',
                snippet: place.description || place.snippet || '',
                email: this.extractEmailFromSnippet(place.description || place.snippet || '')
            };
        });
    }

    // Try to extract email from business description/snippet
    private extractEmailFromSnippet(text: string): string | undefined {
        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        const matches = text.match(emailRegex);
        return matches ? matches[0] : undefined;
    }

    async searchPlaces(params: SerperSearchParams): Promise<SerperResult[]> {
        return this.searchBusinesses({ ...params, type: 'places' });
    }

    async enrichCompanyData(companyName: string, domain?: string): Promise<any> {
        try {
            const query = domain ? `${companyName} ${domain}` : companyName;
            
            const response = await axios.post(
                `${this.baseUrl}/search`,
                {
                    q: `${query} company contact information`,
                    num: 5,
                    gl: 'us',
                    hl: 'en'
                },
                {
                    headers: {
                        'X-API-KEY': this.apiKey,
                        'Content-Type': 'application/json'
                    }
                }
            );

            return this.extractCompanyInfo(response.data);

        } catch (error: any) {
            console.error('Company enrichment error:', error.message);
            return null;
        }
    }

    private extractCompanyInfo(data: any): any {
        const organic = data.organic || [];
        const knowledgeGraph = data.knowledgeGraph;

        return {
            company_info: knowledgeGraph || {},
            search_results: organic.slice(0, 3),
            website: knowledgeGraph?.website || organic[0]?.link,
            description: knowledgeGraph?.description || organic[0]?.snippet
        };
    }
}