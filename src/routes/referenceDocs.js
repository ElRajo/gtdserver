const { Router } = require('express');
const db = require('../db/knex');
const { ValidationError, NotFoundError } = require('../utils/errors');

const router = Router();

// GET /api/projects/:projectId/docs — list reference docs for a project
router.get('/:projectId/docs', async (req, res, next) => {
  try {
    const docs = await db('reference_docs')
      .where({ user_id: req.user.id, project_id: req.params.projectId })
      .orderBy('created_at', 'desc');
    res.json(docs);
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/docs — add a reference doc
router.post('/:projectId/docs', async (req, res, next) => {
  try {
    // Verify the project belongs to the user
    const project = await db('projects')
      .where({ id: req.params.projectId, user_id: req.user.id })
      .first();
    if (!project) throw new NotFoundError('Project');

    const { title, content, sourceUrl } = req.body;
    if (!title || !title.trim()) throw new ValidationError('Title is required');
    if (!content || !content.trim()) throw new ValidationError('Content is required');

    const [doc] = await db('reference_docs')
      .insert({
        user_id: req.user.id,
        project_id: req.params.projectId,
        title: title.trim(),
        content: content.trim(),
        source_url: sourceUrl || null,
      })
      .returning('*');

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/projects/:projectId/docs/:id — update a reference doc
router.patch('/:projectId/docs/:id', async (req, res, next) => {
  try {
    const { title, content, sourceUrl } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = title.trim();
    if (content !== undefined) updates.content = content.trim();
    if (sourceUrl !== undefined) updates.source_url = sourceUrl;

    const [doc] = await db('reference_docs')
      .where({ id: req.params.id, user_id: req.user.id, project_id: req.params.projectId })
      .update({ ...updates, updated_at: db.fn.now() })
      .returning('*');

    if (!doc) throw new NotFoundError('Reference doc');
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:projectId/docs/:id — delete a reference doc
router.delete('/:projectId/docs/:id', async (req, res, next) => {
  try {
    const count = await db('reference_docs')
      .where({ id: req.params.id, user_id: req.user.id, project_id: req.params.projectId })
      .del();
    if (!count) throw new NotFoundError('Reference doc');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
