const { Router } = require('express');
const db = require('../db/knex');
const { ValidationError, NotFoundError } = require('../utils/errors');

const router = Router();

// GET /api/inbox — list unprocessed items (default) or all
router.get('/', async (req, res, next) => {
  try {
    const showAll = req.query.all === 'true';
    let query = db('inbox_items').where({ user_id: req.user.id }).orderBy('created_at', 'desc');
    if (!showAll) {
      query = query.whereNull('processed_at');
    }
    const items = await query;
    res.json(items);
  } catch (err) {
    next(err);
  }
});

// POST /api/inbox — capture a new thought
router.post('/', async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      throw new ValidationError('Content is required');
    }
    const [item] = await db('inbox_items')
      .insert({ user_id: req.user.id, content: content.trim() })
      .returning('*');
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/inbox/:id — update an inbox item (e.g. mark processed)
router.patch('/:id', async (req, res, next) => {
  try {
    const { content, processed } = req.body;
    const updates = {};
    if (content !== undefined) updates.content = content.trim();
    if (processed === true) updates.processed_at = db.fn.now();
    if (processed === false) updates.processed_at = null;

    const [item] = await db('inbox_items')
      .where({ id: req.params.id, user_id: req.user.id })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');

    if (!item) throw new NotFoundError('Inbox item');
    res.json(item);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/inbox/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const count = await db('inbox_items')
      .where({ id: req.params.id, user_id: req.user.id })
      .del();
    if (!count) throw new NotFoundError('Inbox item');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
