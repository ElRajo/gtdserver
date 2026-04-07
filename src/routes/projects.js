const { Router } = require('express');
const db = require('../db/knex');
const { ValidationError, NotFoundError } = require('../utils/errors');

const router = Router();
const VALID_STATUSES = ['active', 'completed', 'on_hold', 'cancelled'];

// GET /api/projects — list projects, optionally filter by status
router.get('/', async (req, res, next) => {
  try {
    let query = db('projects').where({ user_id: req.user.id });
    if (req.query.status && VALID_STATUSES.includes(req.query.status)) {
      query = query.andWhere({ status: req.query.status });
    }
    const projects = await query.orderBy('created_at', 'desc');
    res.json(projects);
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id — single project with its actions
router.get('/:id', async (req, res, next) => {
  try {
    const project = await db('projects')
      .where({ id: req.params.id, user_id: req.user.id })
      .first();
    if (!project) throw new NotFoundError('Project');

    const actions = await db('actions')
      .where({ project_id: project.id })
      .orderBy('created_at', 'asc');

    // Attach contexts to each action
    for (const action of actions) {
      action.contexts = await db('contexts')
        .join('action_contexts', 'contexts.id', 'action_contexts.context_id')
        .where('action_contexts.action_id', action.id)
        .select('contexts.*');
    }

    res.json({ ...project, actions });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects
router.post('/', async (req, res, next) => {
  try {
    const { name, description, status } = req.body;
    if (!name || !name.trim()) {
      throw new ValidationError('Name is required');
    }
    if (status && !VALID_STATUSES.includes(status)) {
      throw new ValidationError(`Status must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    const [project] = await db('projects')
      .insert({
        user_id: req.user.id,
        name: name.trim(),
        description,
        ...(status && { status }),
      })
      .returning('*');

    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/projects/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const { name, description, status } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name.trim();
    if (description !== undefined) updates.description = description;
    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        throw new ValidationError(`Status must be one of: ${VALID_STATUSES.join(', ')}`);
      }
      updates.status = status;
    }

    const [project] = await db('projects')
      .where({ id: req.params.id, user_id: req.user.id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');

    if (!project) throw new NotFoundError('Project');
    res.json(project);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const count = await db('projects')
      .where({ id: req.params.id, user_id: req.user.id })
      .del();
    if (!count) throw new NotFoundError('Project');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
