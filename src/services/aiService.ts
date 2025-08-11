import OpenAI from 'openai';

interface EnrichmentRequest {
    companyName: string;
    industry?: string;
    location?: string;
    website?: string;
    searchData?: any;
}

interface EnrichmentResponse {
    pain_points: string[];
    business_needs: string[];
    buying_signals: string[];
    lead_score: number;
    industry: string;
    company_size: string;
    decision_makers: string[];
}

export class AIService {
    private openai: OpenAI;

    constructor() {
        if (!process.env.OPENAI_API_KEY) {
            throw new Error('OPENAI_API_KEY is required');
        }

        this.openai = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY
        });
    }

    async enrichLeadData(request: EnrichmentRequest): Promise<EnrichmentResponse> {
        try {
            const prompt = this.buildEnrichmentPrompt(request);

            const response = await this.openai.chat.completions.create({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'You are a B2B sales intelligence expert. Analyze company data and provide business insights in JSON format.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.7,
                max_tokens: 1000
            });

            const content = response.choices[0].message.content;
            if (!content) {
                throw new Error('No response from AI');
            }

            return this.parseAIResponse(content);

        } catch (error: any) {
            console.error('AI enrichment error:', error.message);
            return this.getFallbackResponse(request);
        }
    }

    private buildEnrichmentPrompt(request: EnrichmentRequest): string {
        return `
Analyze this company and provide business intelligence:

Company: ${request.companyName}
Industry: ${request.industry || 'Unknown'}
Location: ${request.location || 'Unknown'}
Website: ${request.website || 'Unknown'}
Additional Data: ${JSON.stringify(request.searchData || {})}

Please provide a JSON response with:
{
    "pain_points": ["3-5 likely business pain points"],
    "business_needs": ["3-5 potential business needs"],
    "buying_signals": ["3-5 indicators they might buy"],
    "lead_score": number between 0-100,
    "industry": "refined industry classification",
    "company_size": "startup/small/medium/large/enterprise",
    "decision_makers": ["likely decision maker titles"]
}

Base your analysis on the company name, industry, and typical challenges in that sector.
        `.trim();
    }

    private parseAIResponse(content: string): EnrichmentResponse {
        try {
            // Extract JSON from response
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
                throw new Error('No JSON found in response');
            }

            const parsed = JSON.parse(jsonMatch[0]);
            
            return {
                pain_points: Array.isArray(parsed.pain_points) ? parsed.pain_points : [],
                business_needs: Array.isArray(parsed.business_needs) ? parsed.business_needs : [],
                buying_signals: Array.isArray(parsed.buying_signals) ? parsed.buying_signals : [],
                lead_score: typeof parsed.lead_score === 'number' ? parsed.lead_score : 50,
                industry: typeof parsed.industry === 'string' ? parsed.industry : 'Unknown',
                company_size: typeof parsed.company_size === 'string' ? parsed.company_size : 'small',
                decision_makers: Array.isArray(parsed.decision_makers) ? parsed.decision_makers : []
            };

        } catch (error) {
            console.error('Failed to parse AI response:', error);
            throw new Error('Invalid AI response format');
        }
    }

    private getFallbackResponse(request: EnrichmentRequest): EnrichmentResponse {
        // Industry-based fallback data
        const industryDefaults: { [key: string]: Partial<EnrichmentResponse> } = {
            'technology': {
                pain_points: ['Scaling infrastructure', 'Security concerns', 'Talent acquisition'],
                business_needs: ['Cloud solutions', 'Development tools', 'Cybersecurity'],
                buying_signals: ['Recent funding', 'Job postings', 'Tech blog posts'],
                lead_score: 70
            },
            'healthcare': {
                pain_points: ['Compliance requirements', 'Patient data security', 'Cost management'],
                business_needs: ['EHR systems', 'Telemedicine', 'Data analytics'],
                buying_signals: ['Regulatory changes', 'Expansion plans', 'Digital transformation'],
                lead_score: 65
            },
            'default': {
                pain_points: ['Operational efficiency', 'Cost reduction', 'Growth challenges'],
                business_needs: ['Automation tools', 'Analytics', 'Process improvement'],
                buying_signals: ['Business expansion', 'New leadership', 'Market changes'],
                lead_score: 50
            }
        };

        const industry = request.industry?.toLowerCase() || 'default';
        const defaults = industryDefaults[industry] || industryDefaults['default'];

        return {
            pain_points: defaults.pain_points || [],
            business_needs: defaults.business_needs || [],
            buying_signals: defaults.buying_signals || [],
            lead_score: defaults.lead_score || 50,
            industry: request.industry || 'Unknown',
            company_size: 'small',
            decision_makers: ['CEO', 'CTO', 'VP Sales']
        };
    }

    async generateLeadPersonalization(leadData: any): Promise<string> {
        try {
            const prompt = `
Generate a personalized outreach message for this lead:

Name: ${leadData.name}
Company: ${leadData.company_name}
Industry: ${leadData.industry}
Pain Points: ${leadData.pain_points?.join(', ')}

Create a brief, professional message that:
1. Mentions their specific industry
2. References a relevant pain point
3. Offers value
4. Keeps it under 100 words

Return only the message text.
            `.trim();

            const response = await this.openai.chat.completions.create({
                model: 'gpt-3.5-turbo',
                messages: [
                    {
                        role: 'system',
                        content: 'You are a sales expert writing personalized outreach messages.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.8,
                max_tokens: 200
            });

            return response.choices[0].message.content || 'Hi there, I\'d love to connect about your business needs.';

        } catch (error) {
            console.error('AI personalization error:', error);
            return 'Hi there, I\'d love to connect about your business needs.';
        }
    }
}