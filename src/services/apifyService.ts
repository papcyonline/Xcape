// src/services/apifyService.ts
import axios from 'axios';

interface ApifySearchParams {
    query: string;
    location: string;
    maxResults: number;
}

interface ApifyResult {
    name: string;
    address?: string;
    phone?: string;
    website?: string;
    category?: string;
    rating?: number;
    email?: string;
}

export class ApifyService {
    private apiKey: string;
    private baseUrl = 'https://api.apify.com/v2';

    constructor() {
        this.apiKey = process.env.APIFY_TOKEN!;
        if (!this.apiKey) {
            throw new Error('APIFY_TOKEN is required');
        }
    }

    async searchBusinesses(params: ApifySearchParams): Promise<ApifyResult[]> {
        try {
            console.log('🏢 Apify API call starting...');
            console.log('🔑 API Key exists:', !!this.apiKey);
            console.log('📍 Search params:', params);

            // Use Google Places scraper
            const actorId = 'nwua9Gu5YrADL7ZDj';
            
            const input = {
                searchTerms: [`${params.query} in ${params.location}`],
                maxCrawledPlaces: params.maxResults,
                language: 'en',
                exportPlaceUrls: false,
                additionalInfo: true,  // Enable to get more contact info
                maxReviews: 0,
                maxImages: 0
            };

            console.log('🚀 Starting Apify actor...');

            // Start the actor
            const response = await axios.post(
                `${this.baseUrl}/acts/${actorId}/runs?token=${this.apiKey}`,
                input,
                {
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            const runId = response.data.data.id;
            console.log('✅ Actor started, run ID:', runId);

            // Wait for completion
            let attempts = 0;
            while (attempts < 20) {
                await this.sleep(5000);
                attempts++;
                
                console.log(`⏳ Checking status... (${attempts}/20)`);
                
                const statusResponse = await axios.get(
                    `${this.baseUrl}/acts/${actorId}/runs/${runId}?token=${this.apiKey}`
                );

                const status = statusResponse.data.data.status;
                console.log('📊 Current status:', status);

                if (status === 'SUCCEEDED') {
                    console.log('🎉 Apify run completed successfully');
                    
                    const resultsResponse = await axios.get(
                        `${this.baseUrl}/acts/${actorId}/runs/${runId}/dataset/items?token=${this.apiKey}&format=json`
                    );
                    
                    console.log('📦 Raw results count:', resultsResponse.data.length);
                    
                    const transformedResults = this.transformResults(resultsResponse.data);
                    console.log('🔄 Transformed results count:', transformedResults.length);
                    
                    return transformedResults;
                }

                if (status === 'FAILED') {
                    console.log('❌ Apify run failed');
                    throw new Error('Apify run failed');
                }
            }

            console.log('⏰ Apify timeout after 20 attempts');
            throw new Error('Apify timeout');

        } catch (error: any) {
            console.error('💥 Apify error:', error.response?.data || error.message);
            
            // DON'T return mock data - just throw the error
            // This forces the system to rely on Serper only
            throw error;
        }
    }

    private transformResults(rawResults: any[]): ApifyResult[] {
        console.log('🔄 Transforming Apify results...');
        
        return rawResults.map((item, index) => {
            console.log(`Processing item ${index + 1}:`, item.title || item.name);
            
            return {
                name: item.title || item.name || `Business ${index + 1}`,
                address: item.address || item.location?.address,
                phone: item.phone || item.phoneNumber,
                website: item.website || item.url,
                category: item.categoryName || item.category,
                rating: item.totalScore || item.rating,
                email: this.extractEmailFromData(item)
            };
        });
    }

    // Try to extract email from various fields
    private extractEmailFromData(item: any): string | undefined {
        // Check various possible email fields
        if (item.email) return item.email;
        if (item.contactEmail) return item.contactEmail;
        
        // Try to extract from description or other text fields
        const textFields = [
            item.description,
            item.about,
            item.contactInfo,
            item.additionalInfo
        ].filter(Boolean);

        for (const text of textFields) {
            const email = this.extractEmailFromText(text);
            if (email) return email;
        }

        return undefined;
    }

    private extractEmailFromText(text: string): string | undefined {
        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        const matches = text.match(emailRegex);
        return matches ? matches[0] : undefined;
    }

    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}