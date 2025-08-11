import { Router } from 'express';
import { supabase } from '../config/database';

const router = Router();

// Create tag
router.post('/', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { name, color } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Tag name is required' });
        }

        const { data: tag, error } = await supabase
            .from('tags')
            .insert({
                user_id: userId,
                name: name.trim(),
                color: color || '#3B82F6'
            })
            .select()
            .single();

        if (error) {
            if (error.code === '23505') { // Unique constraint violation
                return res.status(400).json({ error: 'Tag name already exists' });
            }
            throw error;
        }

        res.status(201).json({
            success: true,
            data: tag,
            message: 'Tag created successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create tag' });
    }
});

// Get all tags
router.get('/', async (req, res) => {
    try {
        const userId = req.user!.id;

        const { data: tags, error } = await supabase
            .from('tags')
            .select(`
                *,
                lead_tags!inner(lead_id)
            `)
            .eq('user_id', userId)
            .order('name');

        if (error) {
            throw error;
        }

        // Count leads for each tag
        const tagsWithCounts = await Promise.all(
            (tags || []).map(async (tag) => {
                const { count } = await supabase
                    .from('lead_tags')
                    .select('*', { count: 'exact', head: true })
                    .eq('tag_id', tag.id);

                return {
                    ...tag,
                    lead_count: count || 0
                };
            })
        );

        res.json({
            success: true,
            data: tagsWithCounts
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch tags' });
    }
});

// Update tag
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;
        const { name, color } = req.body;

        const updates: any = {};
        if (name) updates.name = name.trim();
        if (color) updates.color = color;

        const { data: tag, error } = await supabase
            .from('tags')
            .update(updates)
            .eq('id', id)
            .eq('user_id', userId)
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                return res.status(400).json({ error: 'Tag name already exists' });
            }
            throw error;
        }

        if (!tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        res.json({
            success: true,
            data: tag,
            message: 'Tag updated successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update tag' });
    }
});

// Delete tag
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;

        // Check if tag exists
        const { data: tag, error: tagError } = await supabase
            .from('tags')
            .select('id')
            .eq('id', id)
            .eq('user_id', userId)
            .single();

        if (tagError || !tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        // Delete tag (lead_tags will be deleted automatically due to CASCADE)
        const { error } = await supabase
            .from('tags')
            .delete()
            .eq('id', id)
            .eq('user_id', userId);

        if (error) {
            throw error;
        }

        res.json({
            success: true,
            message: 'Tag deleted successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete tag' });
    }
});

// Tag lead
router.post('/:tagId/leads/:leadId', async (req, res) => {
    try {
        const { tagId, leadId } = req.params;
        const userId = req.user!.id;

        // Verify tag belongs to user
        const { data: tag, error: tagError } = await supabase
            .from('tags')
            .select('id')
            .eq('id', tagId)
            .eq('user_id', userId)
            .single();

        if (tagError || !tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        // Verify lead belongs to user
        const { data: lead, error: leadError } = await supabase
            .from('leads')
            .select('id')
            .eq('id', leadId)
            .eq('user_id', userId)
            .single();

        if (leadError || !lead) {
            return res.status(404).json({ error: 'Lead not found' });
        }

        // Add tag to lead
        const { data: leadTag, error } = await supabase
            .from('lead_tags')
            .insert({
                lead_id: leadId,
                tag_id: tagId
            })
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                return res.status(400).json({ error: 'Lead already has this tag' });
            }
            throw error;
        }

        res.status(201).json({
            success: true,
            data: leadTag,
            message: 'Tag added to lead successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to tag lead' });
    }
});

// Untag lead
router.delete('/:tagId/leads/:leadId', async (req, res) => {
    try {
        const { tagId, leadId } = req.params;
        const userId = req.user!.id;

        // Verify tag belongs to user
        const { data: tag, error: tagError } = await supabase
            .from('tags')
            .select('id')
            .eq('id', tagId)
            .eq('user_id', userId)
            .single();

        if (tagError || !tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        // Remove tag from lead
        const { error } = await supabase
            .from('lead_tags')
            .delete()
            .eq('tag_id', tagId)
            .eq('lead_id', leadId);

        if (error) {
            throw error;
        }

        res.json({
            success: true,
            message: 'Tag removed from lead successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to remove tag' });
    }
});

// Get leads by tag
router.get('/:id/leads', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;
        const { page = 1, limit = 10 } = req.query;
        const offset = (Number(page) - 1) * Number(limit);

        // Verify tag belongs to user
        const { data: tag, error: tagError } = await supabase
            .from('tags')
            .select('*')
            .eq('id', id)
            .eq('user_id', userId)
            .single();

        if (tagError || !tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        // Get leads with this tag
        const { data: leadTags, error } = await supabase
            .from('lead_tags')
            .select(`
                leads (*)
            `)
            .eq('tag_id', id)
            .range(offset, offset + Number(limit) - 1);

        if (error) {
            throw error;
        }

        const leads = leadTags?.map(lt => lt.leads).filter(Boolean) || [];

        // Get total count
        const { count } = await supabase
            .from('lead_tags')
            .select('*', { count: 'exact', head: true })
            .eq('tag_id', id);

        res.json({
            success: true,
            data: {
                tag,
                leads,
                total: count || 0,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil((count || 0) / Number(limit))
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch leads by tag' });
    }
});

// Bulk tag leads
router.post('/bulk-tag', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { tag_id, lead_ids } = req.body;

        if (!tag_id || !lead_ids || !Array.isArray(lead_ids)) {
            return res.status(400).json({ error: 'tag_id and lead_ids array are required' });
        }

        // Verify tag belongs to user
        const { data: tag, error: tagError } = await supabase
            .from('tags')
            .select('id')
            .eq('id', tag_id)
            .eq('user_id', userId)
            .single();

        if (tagError || !tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        // Verify leads belong to user
        const { count: leadsCount } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .in('id', lead_ids);

        if (leadsCount !== lead_ids.length) {
            return res.status(400).json({ error: 'Some leads not found or not accessible' });
        }

        // Create lead-tag relationships
        const leadTags = lead_ids.map(leadId => ({
            lead_id: leadId,
            tag_id: tag_id
        }));

        const { data, error } = await supabase
            .from('lead_tags')
            .upsert(leadTags, { onConflict: 'lead_id,tag_id' })
            .select();

        if (error) {
            throw error;
        }

        res.json({
            success: true,
            data: {
                tagged_count: data?.length || 0,
                tag_id,
                lead_ids
            },
            message: `Successfully tagged ${data?.length || 0} leads`
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to bulk tag leads' });
    }
});

// Bulk untag leads
router.delete('/bulk-untag', async (req, res) => {
    try {
        const userId = req.user!.id;
        const { tag_id, lead_ids } = req.body;

        if (!tag_id || !lead_ids || !Array.isArray(lead_ids)) {
            return res.status(400).json({ error: 'tag_id and lead_ids array are required' });
        }

        // Verify tag belongs to user
        const { data: tag, error: tagError } = await supabase
            .from('tags')
            .select('id')
            .eq('id', tag_id)
            .eq('user_id', userId)
            .single();

        if (tagError || !tag) {
            return res.status(404).json({ error: 'Tag not found' });
        }

        // Remove tags from leads
        const { error } = await supabase
            .from('lead_tags')
            .delete()
            .eq('tag_id', tag_id)
            .in('lead_id', lead_ids);

        if (error) {
            throw error;
        }

        res.json({
            success: true,
            message: `Successfully removed tags from ${lead_ids.length} leads`
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to bulk untag leads' });
    }
});

export default router;