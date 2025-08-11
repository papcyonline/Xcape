import { Router } from 'express';
import { ExportService } from '../services/exportService';
import multer from 'multer';

const router = Router();
const exportService = new ExportService();

// Configure multer for file uploads
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB limit
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'text/csv',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ];
        
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only CSV and Excel files are allowed.'));
        }
    }
});

// Export leads
router.post('/export', async (req, res) => {
    try {
        const userId = req.user!.id;
        const {
            format = 'csv',
            lead_ids,
            filters,
            include_fields
        } = req.body;

        if (!['csv', 'xlsx', 'json'].includes(format)) {
            return res.status(400).json({ error: 'Invalid format. Use csv, xlsx, or json' });
        }

        const exportRequest = {
            format,
            lead_ids,
            filters,
            include_fields
        };

        const { data, filename } = await exportService.exportLeads(userId, exportRequest);

        // Set appropriate headers
        let contentType;
        switch (format) {
            case 'csv':
                contentType = 'text/csv';
                break;
            case 'xlsx':
                contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                break;
            case 'json':
                contentType = 'application/json';
                break;
        }

        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        if (format === 'xlsx') {
            res.send(data);
        } else {
            res.send(data);
        }

    } catch (error) {
        console.error('Export error:', error);
        res.status(500).json({ error: 'Export failed' });
    }
});

// Get export template
router.get('/template/:format', async (req, res) => {
    try {
        const { format } = req.params;

        if (!['csv', 'xlsx'].includes(format)) {
            return res.status(400).json({ error: 'Invalid format. Use csv or xlsx' });
        }

        // Sample template data
        const templateData = [{
            name: 'John Doe',
            company_name: 'Example Corp',
            email: 'john@example.com',
            phone: '+1-555-1234',
            website: 'https://example.com',
            linkedin_url: 'https://linkedin.com/in/johndoe',
            city: 'San Francisco',
            country: 'USA',
            industry: 'Technology',
            pain_points: 'Scaling challenges; Cost optimization',
            lead_score: '75',
            contact_status: 'not_contacted',
            notes: 'Potential high-value client'
        }];

        let data, contentType, filename;

        if (format === 'csv') {
            data = exportService['convertToCSV'](templateData);
            contentType = 'text/csv';
            filename = 'lead_import_template.csv';
        } else {
            data = exportService['convertToXLSX'](templateData);
            contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            filename = 'lead_import_template.xlsx';
        }

        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(data);

    } catch (error) {
        res.status(500).json({ error: 'Failed to generate template' });
    }
});

// Import leads
router.post('/import', upload.single('file'), async (req, res) => {
    try {
        const userId = req.user!.id;
        
        if (!req.file) {
            return res.status(400).json({ error: 'File is required' });
        }

        const {
            mapping = '{}',
            skip_duplicates = 'true',
            update_existing = 'false',
            auto_tag,
            default_source = 'import'
        } = req.body;

        let parsedMapping;
        try {
            parsedMapping = JSON.parse(mapping);
        } catch (error) {
            return res.status(400).json({ error: 'Invalid mapping JSON' });
        }

        // Determine format from file
        const format = req.file.mimetype === 'text/csv' ? 'csv' : 'xlsx';

        // Convert file buffer to base64
        const base64Data = req.file.buffer.toString('base64');

        const importRequest = {
            format,
            data: base64Data,
            mapping: parsedMapping,
            options: {
                skip_duplicates: skip_duplicates === 'true',
                update_existing: update_existing === 'true',
                auto_tag,
                default_source
            }
        };

        const results = await exportService.importLeads(userId, importRequest);

        res.json({
            success: true,
            data: results,
            message: `Import completed. ${results.successful_imports} leads imported successfully.`
        });

    } catch (error) {
        console.error('Import error:', error);
        res.status(500).json({ error: error.message || 'Import failed' });
    }
});

// Preview import data
router.post('/preview', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'File is required' });
        }

        // Determine format from file
        const format = req.file.mimetype === 'text/csv' ? 'csv' : 'xlsx';

        // Convert file buffer to base64
        const base64Data = req.file.buffer.toString('base64');

        // Parse data to show preview
        const rawData = exportService['parseImportData'](base64Data, format);
        
        // Get first 5 rows for preview
        const preview = rawData.slice(0, 5);
        
        // Get available fields
        const availableFields = rawData.length > 0 ? Object.keys(rawData[0]) : [];

        // Suggest mapping based on common field names
        const suggestedMapping = exportService['suggestFieldMapping'](availableFields);

        res.json({
            success: true,
            data: {
                total_rows: rawData.length,
                preview_rows: preview,
                available_fields: availableFields,
                suggested_mapping: suggestedMapping
            }
        });

    } catch (error) {
        console.error('Preview error:', error);
        res.status(500).json({ error: 'Failed to preview file' });
    }
});

// Get export/import history
router.get('/history', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { page = 1, limit = 10 } = req.query;
        const offset = (Number(page) - 1) * Number(limit);

        // This would typically come from a separate exports table
        // For now, return placeholder data
        const history = [
            {
                id: '1',
                type: 'export',
                format: 'csv',
                status: 'completed',
                record_count: 150,
                created_at: new Date().toISOString(),
                download_url: '/api/export/download/1'
            },
            {
                id: '2',
                type: 'import',
                format: 'xlsx',
                status: 'completed',
                record_count: 75,
                successful_imports: 70,
                failed_imports: 5,
                created_at: new Date(Date.now() - 86400000).toISOString()
            }
        ];

        res.json({
            success: true,
            data: history,
            total: history.length,
            page: Number(page),
            limit: Number(limit)
        });

    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch history' });
    }
});

// Get field mapping suggestions
router.get('/field-suggestions', (req, res) => {
    const fieldMappings = {
        // Common CSV headers -> Lead fields
        'Name': 'name',
        'Full Name': 'name',
        'Contact Name': 'name',
        'Company': 'company_name',
        'Company Name': 'company_name',
        'Organization': 'company_name',
        'Email': 'email',
        'Email Address': 'email',
        'Phone': 'phone',
        'Phone Number': 'phone',
        'Website': 'website',
        'URL': 'website',
        'LinkedIn': 'linkedin_url',
        'LinkedIn URL': 'linkedin_url',
        'City': 'city',
        'Location': 'city',
        'Country': 'country',
        'Industry': 'industry',
        'Sector': 'industry',
        'Pain Points': 'pain_points',
        'Challenges': 'pain_points',
        'Score': 'lead_score',
        'Lead Score': 'lead_score',
        'Status': 'contact_status',
        'Contact Status': 'contact_status',
        'Notes': 'notes',
        'Comments': 'notes'
    };

    res.json({
        success: true,
        data: {
            suggested_mappings: fieldMappings,
            available_lead_fields: [
                'name',
                'company_name',
                'email',
                'phone',
                'website',
                'linkedin_url',
                'city',
                'country',
                'industry',
                'pain_points',
                'lead_score',
                'contact_status',
                'notes'
            ]
        }
    });
});

export default router;