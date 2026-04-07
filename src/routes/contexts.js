const { Router } = require('express');
const db = require('../db/knex');
const { ValidationError, NotFoundError } = require('../utils/errors');

const router = Router();

// GET /api/contexts
router.get('/', async (req, res, next) => {
  try {
    const contexts = await db('contexts')
      .where({ user_id: req.user.id })
      .orderBy('name');
    res.json(contexts);
  } catch (err) {
    next(err);
  }
});

// POST /api/contexts
router.post('/', async (req, res, next) => {
  try {
    const { name, description } = req.body;
    if (!name || !name.trim()) {
      throw new ValidationError('Name is required');
    }
    const [ctx] = await db('contexts')
      .insert({ user_id: req.user.id, name: name.trim(), description })
      .returning('*');
    res.status(201).json(ctx);
  } catch (err) {
    if (err.code === '23505') {
      return next(new ValidationError('Context name already exists'));
    }
    next(err);
  }
});

// PATCH /api/contexts/:id
router.patch('/:id', async (req, res, next) => {
  try {
    const { name, description } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name.trim();
    if (description !== undefined) updates.description = description;

    const [ctx] = await db('contexts')
      .where({ id: req.params.id, user_id: req.user.id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');

    if (!ctx) throw new NotFoundError('Context');
    res.json(ctx);
  } catch (err) {
    if (err.code === '23505') {
      return next(new ValidationError('Context name already exists'));
    }
    next(err);
  }
});

// DELETE /api/contexts/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const count = await db('contexts')
      .where({ id: req.params.id, user_id: req.user.id })
      .del();
    if (!count) throw new NotFoundError('Context');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
