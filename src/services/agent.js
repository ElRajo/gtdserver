const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config');
const db = require('../db/knex');

const client = new Anthropic({ apiKey: config.ai.anthropicApiKey });

// ── Tool definitions ─────────────────────────────────────────────────

const tools = [
  {
    name: 'get_project_details',
    description: 'Get the project name, description, and status.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_completed_actions',
    description: 'Get all completed actions for this project, to understand what has already been done.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_active_actions',
    description: 'Get all active and waiting actions for this project, to avoid suggesting duplicates.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_reference_docs',
    description: 'Get user-provided reference documents (emails, notes, web content) attached to this project.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'web_search',
    description: 'Search the web for information relevant to the project. Use this to look up how-to guides, regulations, processes, or any external information that would help decompose the project into concrete next actions.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The search query to look up.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'suggest_actions',
    description: 'Submit your final list of suggested next actions. Call this once after gathering all context. Each action should be a concrete, physical next step.',
    input_schema: {
      type: 'object',
      properties: {
        actions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: {
                type: 'string',
                description: 'A concise, actionable title starting with a verb (e.g. "Call dentist to schedule appointment").',
              },
              notes: {
                type: 'string',
                description: 'Optional additional context or rationale for this action.',
              },
              energy_level: {
                type: 'string',
                enum: ['low', 'medium', 'high'],
                description: 'Estimated energy required.',
              },
              estimated_minutes: {
                type: 'integer',
                description: 'Estimated time in minutes.',
              },
              context_names: {
                type: 'array',
                items: { type: 'string' },
                description: 'Suggested context tags (e.g. ["computer", "phone", "errands"]).',
              },
            },
            required: ['title'],
          },
          description: 'The list of suggested next actions.',
        },
      },
      required: ['actions'],
    },
  },
];

const SYSTEM_PROMPT = `You are a GTD (Getting Things Done) productivity assistant. Your job is to help decompose a project into concrete, actionable next steps.

Follow the GTD methodology:
- Each action should be a single, physical, visible activity — not vague or multi-step.
- Actions should start with a verb (e.g. "Call", "Email", "Draft", "Research", "Buy").
- Consider what has already been done (completed actions) and what is currently in progress (active/waiting actions).
- Use the reference documents the user has attached for context.
- If the project is unfamiliar, use web_search to look up relevant procedures, requirements, or best practices.
- Suggest context tags that make sense (e.g. "computer", "phone", "errands", "home", "office").

Workflow:
1. First call get_project_details to understand the project.
2. Call get_completed_actions and get_active_actions to see current state.
3. Call get_reference_docs to read any attached materials.
4. Optionally call web_search if you need external information.
5. Finally, call suggest_actions with your complete list of recommended next actions.

Be practical and specific. Suggest 3-8 actions depending on the project complexity.`;

// ── Tool executors ───────────────────────────────────────────────────

async function executeTool(toolName, toolInput, context) {
  const { projectId, userId } = context;

  switch (toolName) {
    case 'get_project_details': {
      const project = await db('projects')
        .where({ id: projectId, user_id: userId })
        .first();
      return project
        ? JSON.stringify({ name: project.name, description: project.description, status: project.status })
        : JSON.stringify({ error: 'Project not found' });
    }

    case 'get_completed_actions': {
      const actions = await db('actions')
        .where({ project_id: projectId, user_id: userId, status: 'completed' })
        .select('title', 'notes', 'completed_at')
        .orderBy('completed_at', 'desc');
      return JSON.stringify(actions);
    }

    case 'get_active_actions': {
      const actions = await db('actions')
        .where({ project_id: projectId, user_id: userId })
        .whereIn('status', ['active', 'waiting'])
        .select('title', 'notes', 'status', 'energy_level', 'estimated_minutes')
        .orderBy('created_at', 'desc');
      return JSON.stringify(actions);
    }

    case 'get_reference_docs': {
      const docs = await db('reference_docs')
        .where({ project_id: projectId, user_id: userId })
        .select('title', 'content', 'source_url')
        .orderBy('created_at', 'desc');
      return JSON.stringify(docs);
    }

    case 'web_search': {
      return await tavilySearch(toolInput.query);
    }

    default:
      return JSON.stringify({ error: `Unknown tool: ${toolName}` });
  }
}

// ── Tavily web search ────────────────────────────────────────────────

async function tavilySearch(query) {
  if (!config.tavily.apiKey) {
    return JSON.stringify({ error: 'Web search not configured (no TAVILY_API_KEY).' });
  }

  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: config.tavily.apiKey,
      query,
      max_results: 5,
      include_answer: true,
    }),
  });

  if (!res.ok) {
    return JSON.stringify({ error: `Search failed: ${res.status}` });
  }

  const data = await res.json();
  const results = {
    answer: data.answer || null,
    sources: (data.results || []).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.content?.slice(0, 500),
    })),
  };
  return JSON.stringify(results);
}

// ── Agent loop ───────────────────────────────────────────────────────

const MAX_ITERATIONS = 10;

async function decomposeProject(projectId, userId) {
  const messages = [
    { role: 'user', content: 'Please analyze this project and suggest concrete next actions.' },
  ];

  let suggestedActions = null;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await client.messages.create({
      model: config.ai.model,
      max_tokens: config.ai.maxTokens,
      system: SYSTEM_PROMPT,
      tools,
      messages,
    });

    // Collect any text and tool_use blocks
    const toolUseBlocks = response.content.filter((b) => b.type === 'tool_use');

    // If the model stopped without tool calls, we're done
    if (response.stop_reason === 'end_turn' && toolUseBlocks.length === 0) {
      break;
    }

    // Add assistant's response to messages
    messages.push({ role: 'assistant', content: response.content });

    // Process each tool call
    const toolResults = [];
    for (const block of toolUseBlocks) {
      if (block.name === 'suggest_actions') {
        // This is the final output tool
        suggestedActions = block.input.actions || [];
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: JSON.stringify({ status: 'ok', count: suggestedActions.length }),
        });
      } else {
        const result = await executeTool(block.name, block.input, { projectId, userId });
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: result,
        });
      }
    }

    messages.push({ role: 'user', content: toolResults });

    // If we got suggestions, we're done
    if (suggestedActions) break;

    // If model says it's done, break
    if (response.stop_reason === 'end_turn') break;
  }

  return suggestedActions || [];
}

module.exports = { decomposeProject };
