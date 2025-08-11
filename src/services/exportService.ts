import { supabase } from '../config/database';
import * as XLSX from 'xlsx';

interface ExportRequest {
    format: 'csv' | 'xlsx' | 'json';
    lead_ids?: string[];
    filters?: {
        status?: string;
        industry?: string;
        source?: string;
        tags?: string[];
        score_min?: number;
        score_max?: number;
        date_from?: string;
        date_to?: string;
    };
    include_fields?: string[];
}

interface ImportRequest {
    format: 'csv' | 'xlsx';
    data: string; // Base64 encoded file data
    mapping: { [csvColumn: string]: string };
    options: {
        skip_duplicates: boolean;
        update_existing: boolean;
        auto_tag?: string;
        default_source?: string;
    };
}

export class ExportService {
    async exportLeads(userId: string, request: ExportRequest): Promise<{ data: any; filename: string }> {
        try {
            // Build query
            let query = supabase
                .from('leads')
                .select(`
                    *,
                    tags:lead_tags(
                        tag:tags(name, color)
                    )
                `)
                .eq('user_id', userId);

            // Apply filters
            if (request.lead_ids && request.lead_ids.length > 0) {
                query = query.in('id', request.lead_ids);
            }

            if (request.filters) {
                const { status, industry, source, score_min, score_max, date_from, date_to } = request.filters;
                
                if (status) query = query.eq('contact_status', status);
                if (industry) query = query.eq('industry', industry);
                if (source) query = query.eq('source', source);
                if (score_min) query = query.gte('lead_score', score_min);
                if (score_max) query = query.lte('lead_score', score_max);
                if (date_from) query = query.gte('created_at', date_from);
                if (date_to) query = query.lte('created_at', date_to);
            }

            const { data: leads, error } = await query.order('created_at', { ascending: false });

            if (error) {
                throw new Error(`Failed to fetch leads: ${error.message}`);
            }

            // Transform data for export
            const exportData = this.transformLeadsForExport(leads || [], request.include_fields);

            // Generate filename
            const timestamp = new Date().toISOString().split('T')[0];
            const filename = `leads_export_${timestamp}.${request.format}`;

            // Format data based on export type
            let formattedData;
            switch (request.format) {
                case 'csv':
                    formattedData = this.convertToCSV(exportData);
                    break;
                case 'xlsx':
                    formattedData = this.convertToXLSX(exportData);
                    break;
                case 'json':
                    formattedData = JSON.stringify(exportData, null, 2);
                    break;
                default:
                    throw new Error('Unsupported export format');
            }

            return { data: formattedData, filename };

        } catch (error) {
            console.error('Export failed:', error);
            throw error;
        }
    }

    async importLeads(userId: string, request: ImportRequest): Promise<{
        total_rows: number;
        successful_imports: number;
        failed_imports: number;
        errors: Array<{ row: number; error: string }>;
        created_leads: string[];
    }> {
        try {
            // Parse uploaded data
            const rawData = this.parseImportData(request.data, request.format);
            
            // Map and validate data
            const { mappedData, errors } = this.mapAndValidateData(rawData, request.mapping);

            const results = {
                total_rows: rawData.length,
                successful_imports: 0,
                failed_imports: 0,
                errors: errors,
                created_leads: [] as string[]
            };

            // Process valid leads
            for (let i = 0; i < mappedData.length; i++) {
                try {
                    const leadData = mappedData[i];
                    
                    // Check for duplicates if skip_duplicates is true
                    if (request.options.skip_duplicates) {
                        const isDuplicate = await this.checkDuplicate(userId, leadData);
                        if (isDuplicate) {
                            results.failed_imports++;
                            results.errors.push({ row: i + 1, error: 'Duplicate lead (email already exists)' });
                            continue;
                        }
                    }

                    // Prepare lead for insertion
                    const newLead = {
                        user_id: userId,
                        name: leadData.name,
                        company_name: leadData.company_name,
                        email: leadData.email,
                        phone: leadData.phone,
                        website: leadData.website,
                        linkedin_url: leadData.linkedin_url,
                        city: leadData.city,
                        country: leadData.country,
                        industry: leadData.industry,
                        pain_points: leadData.pain_points ? [leadData.pain_points] : [],
                        lead_score: leadData.lead_score || 50,
                        source: request.options.default_source || 'import',
                        contact_status: leadData.contact_status || 'not_contacted',
                        notes: leadData.notes
                    };

                    // Insert lead
                    const { data: createdLead, error } = await supabase
                        .from('leads')
                        .insert(newLead)
                        .select()
                        .single();

                    if (error) {
                        throw error;
                    }

                    results.successful_imports++;
                    results.created_leads.push(createdLead.id);

                    // Auto-tag if specified
                    if (request.options.auto_tag) {
                        await this.autoTagLead(userId, createdLead.id, request.options.auto_tag);
                    }

                } catch (error) {
                    results.failed_imports++;
                    results.errors.push({ 
                        row: i + 1, 
                        error: error.message || 'Unknown error during import' 
                    });
                }
            }

            return results;

        } catch (error) {
            console.error('Import failed:', error);
            throw error;
        }
    }

    private transformLeadsForExport(leads: any[], includeFields?: string[]): any[] {
        return leads.map(lead => {
            const exportLead: any = {
                id: lead.id,
                name: lead.name,
                company_name: lead.company_name,
                email: lead.email,
                phone: lead.phone,
                website: lead.website,
                linkedin_url: lead.linkedin_url,
                city: lead.city,
                country: lead.country,
                industry: lead.industry,
                pain_points: Array.isArray(lead.pain_points) ? lead.pain_points.join('; ') : '',
                business_needs: Array.isArray(lead.business_needs) ? lead.business_needs.join('; ') : '',
                buying_signals: Array.isArray(lead.buying_signals) ? lead.buying_signals.join('; ') : '',
                lead_score: lead.lead_score,
                source: lead.source,
                contact_status: lead.contact_status,
                notes: lead.notes,
                tags: lead.tags?.map((t: any) => t.tag?.name).filter(Boolean).join(', ') || '',
                created_at: lead.created_at,
                updated_at: lead.updated_at
            };

            // Filter fields if specified
            if (includeFields && includeFields.length > 0) {
                const filteredLead: any = {};
                includeFields.forEach(field => {
                    if (exportLead.hasOwnProperty(field)) {
                        filteredLead[field] = exportLead[field];
                    }
                });
                return filteredLead;
            }

            return exportLead;
        });
    }

    private convertToCSV(data: any[]): string {
        if (data.length === 0) return '';

        const headers = Object.keys(data[0]);
        const csvHeaders = headers.join(',');
        
        const csvRows = data.map(row => {
            return headers.map(header => {
                const value = row[header] || '';
                // Escape quotes and wrap in quotes if contains comma/quote
                const stringValue = String(value).replace(/"/g, '""');
                return stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n') 
                    ? `"${stringValue}"` 
                    : stringValue;
            }).join(',');
        });

        return [csvHeaders, ...csvRows].join('\n');
    }

    private convertToXLSX(data: any[]): Buffer {
        const worksheet = XLSX.utils.json_to_sheet(data);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads');
        
        return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    }

    private parseImportData(base64Data: string, format: 'csv' | 'xlsx'): any[] {
        const buffer = Buffer.from(base64Data, 'base64');

        if (format === 'xlsx') {
            const workbook = XLSX.read(buffer);
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            return XLSX.utils.sheet_to_json(worksheet);
        } else {
            // CSV parsing
            const csvText = buffer.toString('utf-8');
            return this.parseCSV(csvText);
        }
    }

    private parseCSV(csvText: string): any[] {
        const lines = csvText.split('\n').filter(line => line.trim());
        if (lines.length === 0) return [];

        const headers = this.parseCSVLine(lines[0]);
        const data = [];

        for (let i = 1; i < lines.length; i++) {
            const values = this.parseCSVLine(lines[i]);
            const row: any = {};
            
            headers.forEach((header, index) => {
                row[header.trim()] = values[index]?.trim() || '';
            });
            
            data.push(row);
        }

        return data;
    }

    private parseCSVLine(line: string): string[] {
        const result = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];

            if (char === '"' && inQuotes && nextChar === '"') {
                current += '"';
                i++; // Skip next quote
            } else if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                result.push(current);
                current = '';
            } else {
                current += char;
            }
        }

        result.push(current);
        return result;
    }

    private mapAndValidateData(rawData: any[], mapping: { [csvColumn: string]: string }): {
        mappedData: any[];
        errors: Array<{ row: number; error: string }>;
    } {
        const mappedData = [];
        const errors = [];

        for (let i = 0; i < rawData.length; i++) {
            try {
                const row = rawData[i];
                const mappedRow: any = {};

                // Apply field mapping
                Object.entries(mapping).forEach(([csvField, leadField]) => {
                    if (row.hasOwnProperty(csvField)) {
                        mappedRow[leadField] = row[csvField];
                    }
                });

                // Validate required fields
                if (!mappedRow.name && !mappedRow.company_name) {
                    errors.push({ row: i + 1, error: 'Name or company name is required' });
                    continue;
                }

                // Validate email format if provided
                if (mappedRow.email && !this.isValidEmail(mappedRow.email)) {
                    errors.push({ row: i + 1, error: 'Invalid email format' });
                    continue;
                }

                // Validate lead score
                if (mappedRow.lead_score) {
                    const score = parseInt(mappedRow.lead_score);
                    if (isNaN(score) || score < 0 || score > 100) {
                        mappedRow.lead_score = 50; // Default score
                    } else {
                        mappedRow.lead_score = score;
                    }
                }

                mappedData.push(mappedRow);

            } catch (error) {
                errors.push({ row: i + 1, error: error.message || 'Row parsing error' });
            }
        }

        return { mappedData, errors };
    }

    private async checkDuplicate(userId: string, leadData: any): Promise<boolean> {
        if (!leadData.email) return false;

        const { count } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .eq('email', leadData.email);

        return (count || 0) > 0;
    }

    private async autoTagLead(userId: string, leadId: string, tagName: string): Promise<void> {
        try {
            // Find or create tag
            let { data: tag, error } = await supabase
                .from('tags')
                .select('id')
                .eq('user_id', userId)
                .eq('name', tagName)
                .single();

            if (error || !tag) {
                // Create tag if it doesn't exist
                const { data: newTag, error: createError } = await supabase
                    .from('tags')
                    .insert({
                        user_id: userId,
                        name: tagName,
                        color: '#10B981' // Default green color for imported leads
                    })
                    .select()
                    .single();

                if (createError) {
                    console.error('Failed to create auto-tag:', createError);
                    return;
                }

                tag = newTag;
            }

            // Tag the lead
            await supabase
                .from('lead_tags')
                .insert({
                    lead_id: leadId,
                    tag_id: tag.id
                });

        } catch (error) {
            console.error('Auto-tagging failed:', error);
        }
    }

    private isValidEmail(email: string): boolean {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }
}