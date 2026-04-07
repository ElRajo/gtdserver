/**
 * Initial GTD schema: users, contexts, projects, actions, inbox_items.
 */
exports.up = async function (knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  // ── Users ──────────────────────────────────────────────────────────
  await knex.schema.createTable('users', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('email').notNullable().unique();
    t.string('password_hash').notNullable();
    t.string('display_name');
    t.timestamps(true, true);
  });

  // ── Contexts ───────────────────────────────────────────────────────
  await knex.schema.createTable('contexts', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('name').notNullable();
    t.text('description');
    t.timestamps(true, true);
    t.unique(['user_id', 'name']);
  });

  // ── Projects ───────────────────────────────────────────────────────
  await knex.schema.createTable('projects', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('name').notNullable();
    t.text('description');
    t.enu('status', ['active', 'completed', 'on_hold', 'cancelled']).notNullable().defaultTo('active');
    t.timestamps(true, true);
  });

  // ── Actions (next actions) ─────────────────────────────────────────
  await knex.schema.createTable('actions', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.uuid('project_id').references('id').inTable('projects').onDelete('SET NULL');
    t.string('title').notNullable();
    t.text('notes');
    t.enu('status', ['active', 'completed', 'waiting']).notNullable().defaultTo('active');
    t.enu('energy_level', ['low', 'medium', 'high']).defaultTo('medium');
    t.integer('estimated_minutes');
    t.date('due_date');
    t.timestamp('completed_at');
    t.timestamps(true, true);
  });

  // ── Action ↔ Context (many-to-many) ────────────────────────────────
  await knex.schema.createTable('action_contexts', (t) => {
    t.uuid('action_id').notNullable().references('id').inTable('actions').onDelete('CASCADE');
    t.uuid('context_id').notNullable().references('id').inTable('contexts').onDelete('CASCADE');
    t.primary(['action_id', 'context_id']);
  });

  // ── Inbox Items ────────────────────────────────────────────────────
  await knex.schema.createTable('inbox_items', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.text('content').notNullable();
    t.timestamp('processed_at');
    t.timestamps(true, true);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('inbox_items');
  await knex.schema.dropTableIfExists('action_contexts');
  await knex.schema.dropTableIfExists('actions');
  await knex.schema.dropTableIfExists('projects');
  await knex.schema.dropTableIfExists('contexts');
  await knex.schema.dropTableIfExists('users');
};
