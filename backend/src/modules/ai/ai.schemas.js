export const POST_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Concise internal title for the post' },
    hook: { type: 'STRING', description: 'Compelling opening sentence(s) of the post' },
    body: { type: 'STRING', description: 'Complete formatted LinkedIn post text' },
    hashtags: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: '3 to 5 relevant LinkedIn hashtags starting with #',
    },
    contentPillar: { type: 'STRING', description: 'Content pillar covered by this post' },
    suggestedPostingTime: {
      type: 'STRING',
      description: 'Suggested posting time in HH:MM 24-hour format',
    },
    reasoning: {
      type: 'STRING',
      description: 'Short internal content rationale (never shown publicly)',
    },
  },
  required: [
    'title',
    'hook',
    'body',
    'hashtags',
    'contentPillar',
    'suggestedPostingTime',
    'reasoning',
  ],
};

export const IDEAS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    ideas: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          topic: { type: 'STRING' },
          description: { type: 'STRING' },
          category: { type: 'STRING' },
          relevanceScore: { type: 'NUMBER' },
        },
        required: ['topic', 'description', 'category', 'relevanceScore'],
      },
    },
  },
  required: ['ideas'],
};

export const TOPIC_ANALYSIS_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    analyses: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          index: { type: 'INTEGER' },
          category: { type: 'STRING' },
          relevanceScore: { type: 'NUMBER' },
          researchSummary: { type: 'STRING' },
        },
        required: ['index', 'category', 'relevanceScore', 'researchSummary'],
      },
    },
  },
  required: ['analyses'],
};

export const COMMENT_REPLY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    contextSummary: { type: 'STRING' },
    replies: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
  },
  required: ['contextSummary', 'replies'],
};
