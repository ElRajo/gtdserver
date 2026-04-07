const { Router } = require('express');
const db = require('../db/knex');
const { ValidationError, NotFoundError } = require('../utils/errors');

const router = Router();
const VALID_STATUSES = ['active', 'completed', 'waiting'];
const VALID_ENERGY = ['low', 'medium', 'high'];

// ── helpers ──────────────────────────────────────────────────────────
async function attachContexts(action) {
  action.contexts = await db('contexts')
    .join('action_contexts', 'contexts.id', 'action_contexts.context_id')
    .where('action_contexts.action_id', action.id)
    .select('contexts.*');
  return action;
}

async function syncContexts(actionId, contextIds) {
  await db('action_contexts').where({ action_id: actionId }).del();
  if (contextIds && contextIds.length) {
    const rows = contextIds.map((cid) => ({ action_id: actionId, context_id: cid }));
    await db('action_contexts').insert(rows);
  }
}

// ── routes ───────────────────────────────────────────────────────────

// GET /api/actions — list actions; filter by status, project_id, context_id
router.get('/', async (req, res, next) => {
  try {
    let query = db('actions').where({ 'actions.user_id': req.user.id });

    if (req.query.status && VALID_STATUSES.includes(req.query.status)) {
      query = query.andWhere({ 'actions.status': req.query.status });
    }
    if (req.query.project_id) {
      query = query.andWhere({ 'actions.project_id': req.query.project_id });
    }
    if (req.query.context_id) {
      query = query
        .join('action_contexts', 'actions.id', 'action_contexts.action_id')
        .where('action_contexts.context_id', req.query.context_id)
        .select('actions.*');
    }

    const actions = await query.select('actions.*').orderBy('actions.created_at', 'desc');

    for (const a of actions) {
      await attachContexts(a);
    }

    res.json(actions);
  } catch (err) {
    next(err);
  }
});

// GET /api/actions/:id
router.get('/:id', async (req, res, next) => {
  try {
    const action = await db('actions')
      .where({ id: req.params.id, user_id: req.user.id })
      .first();
    if (!action) throw new NotFoundError('Action');
    await attachContexts(action);
    res.json(action);
  } catch (err) {
    next(err);
  }
});

// POST /api/actions
router.post('/', async (req, res, next) => {
  try {
    const { title, notes, status, energyLevel, estimatedMinutes, dueDate, projectId, contextIds } = req.body;

    if (!title || !title.trim()) {
      throw new ValidationError('Title is required');
    }
    if (status && !VALID_STATUSES.includes(status)) {
      throw new ValidationError(`Status must be one of: ${VALID_STATUSES.join(', ')}`);
    }
    if (energyLevel && !VALID_ENERGY.includes(energyLevel)) {
      throw new ValidationError(`Energy level must be one of: ${VALID_ENERGY.join(', ')}`);
    }

    const [action] = await db('actions')
      .insert({
        user_id: req.user.id,
        title: title.trim(),
        notes,
        status: status || 'active',
        energy_level: energyLevel || 'medium',
        estimated_minutes: estimatedMinutes,
        due_date: dueDate,
        project_id: projectId,
      })
      .returning('*');

    if (contextIds && contextIds.length) {
      await syncContexts(action.id, contextIds);
    }
    await attachContexts(action);

    res.status(201).json(action);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/actions/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const { title, notes, status, energyLevel, estimatedMinutes, dueDate, projectId, contextIds } = req.body;
    const updates = {};

    if (title !== undefined) updates.title = title.trim();
    if (notes !== undefined) updates.notes = notes;
    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        throw new ValidationError(`Status must be one of: ${VALID_STATUSES.join(', ')}`);
      }
      updates.status = status;
      if (status === 'completed') updates.completed_at = db.fn.now();
    }
    if (energyLevel !== undefined) {
      if (!VALID_ENERGY.includes(energyLevel)) {
        throw new ValidationError(`Energy level must be one of: ${VALID_ENERGY.join(', ')}`);
      }
      updates.energy_level = energyLevel;
    }
    if (estimatedMinutes !== undefined) updates.estimated_minutes = estimatedMinutes;
    if (dueDate !== undefined) updates.due_date = dueDate;
    if (projectId !== undefined) updates.project_id = projectId;

    const [action] = await db('actions')
      .where({ id: req.params.id, user_id: req.user.id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');

    if (!action) throw new NotFoundError('Action');

    if (contextIds !== undefined) {
      await syncContexts(action.id, contextIds);
    }
    await attachContexts(action);

    res.json(action);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/actions/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const count = await db('actions')
      .where({ id: req.params.id, user_id: req.user.id })
      .del();
    if (!count) throw new NotFoundError('Action');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
