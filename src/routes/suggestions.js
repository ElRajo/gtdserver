const { Router } = require('express');
const db = require('../db/knex');
const { NotFoundError, ValidationError } = require('../utils/errors');
const { decomposeProject } = require('../services/agent');
const config = require('../config');

const router = Router();

// POST /api/projects/:projectId/decompose — run the AI agent
router.post('/:projectId/decompose', async (req, res, next) => {
  try {
    if (!config.ai.anthropicApiKey) {
      throw new ValidationError('AI is not configured. Set ANTHROPIC_API_KEY in your .env file.');
    }

    const project = await db('projects')
      .where({ id: req.params.projectId, user_id: req.user.id })
      .first();
    if (!project) throw new NotFoundError('Project');

    const suggestions = await decomposeProject(project.id, req.user.id);

    // Store suggestions in the database
    const inserted = [];
    for (const s of suggestions) {
      const [row] = await db('action_suggestions')
        .insert({
          user_id: req.user.id,
          project_id: project.id,
          title: s.title,
          notes: s.notes || null,
          energy_level: s.energy_level || 'medium',
          estimated_minutes: s.estimated_minutes || null,
          context_names: JSON.stringify(s.context_names || []),
          status: 'pending',
        })
        .returning('*');
      inserted.push(row);
    }

    res.status(201).json(inserted);
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:projectId/suggestions — list pending suggestions
router.get('/:projectId/suggestions', async (req, res, next) => {
  try {
    const statusFilter = req.query.status || 'pending';
    const suggestions = await db('action_suggestions')
      .where({ user_id: req.user.id, project_id: req.params.projectId, status: statusFilter })
      .orderBy('created_at', 'asc');
    res.json(suggestions);
  } catch (err) {
    next(err);
  }
});

// POST /api/suggestions/:id/accept — convert suggestion into a real action
router.post('/suggestions/:id/accept', async (req, res, next) => {
  try {
    const suggestion = await db('action_suggestions')
      .where({ id: req.params.id, user_id: req.user.id, status: 'pending' })
      .first();
    if (!suggestion) throw new NotFoundError('Suggestion');

    // Create the real action
    const [action] = await db('actions')
      .insert({
        user_id: req.user.id,
        project_id: suggestion.project_id,
        title: suggestion.title,
        notes: suggestion.notes,
        energy_level: suggestion.energy_level || 'medium',
        estimated_minutes: suggestion.estimated_minutes,
        status: 'active',
      })
      .returning('*');

    // Try to match context names to existing contexts and link them
    const contextNames = suggestion.context_names || [];
    if (contextNames.length) {
      const existingContexts = await db('contexts')
        .where({ user_id: req.user.id })
        .whereRaw('LOWER(name) = ANY(?)', [contextNames.map((n) => n.toLowerCase())]);

      if (existingContexts.length) {
        const rows = existingContexts.map((c) => ({ action_id: action.id, context_id: c.id }));
        await db('action_contexts').insert(rows);
      }
    }

    // Mark suggestion as accepted
    await db('action_suggestions')
      .where({ id: suggestion.id })
      .update({ status: 'accepted', updated_at: db.fn.now() });

    res.status(201).json(action);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/suggestions/:id — dismiss a suggestion
router.delete('/suggestions/:id', async (req, res, next) => {
  try {
    const [updated] = await db('action_suggestions')
      .where({ id: req.params.id, user_id: req.user.id, status: 'pending' })
      .update({ status: 'dismissed', updated_at: db.fn.now() })
      .returning('*');

    if (!updated) throw new NotFoundError('Suggestion');
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
