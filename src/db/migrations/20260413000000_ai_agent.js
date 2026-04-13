/**
 * AI agent tables: reference_docs and action_suggestions.
 */
exports.up = async function (knex) {
  // ── Reference Documents ────────────────────────────────────────────
  await knex.schema.createTable('reference_docs', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.uuid('project_id').references('id').inTable('projects').onDelete('CASCADE');
    t.string('title').notNullable();
    t.text('content').notNullable();
    t.string('source_url');
    t.timestamps(true, true);
  });

  // ── Action Suggestions ─────────────────────────────────────────────
  await knex.schema.createTable('action_suggestions', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.uuid('project_id').notNullable().references('id').inTable('projects').onDelete('CASCADE');
    t.string('title').notNullable();
    t.text('notes');
    t.enu('energy_level', ['low', 'medium', 'high']).defaultTo('medium');
    t.integer('estimated_minutes');
    t.jsonb('context_names').defaultTo('[]');
    t.enu('status', ['pending', 'accepted', 'dismissed']).notNullable().defaultTo('pending');
    t.timestamps(true, true);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('action_suggestions');
  await knex.schema.dropTableIfExists('reference_docs');
};
